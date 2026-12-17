-- 맡김: 업종별 '자리' (같은 시간에 몇 대·몇 명, 하루 최대, 작업 사이 여유, 맡겨 두는 일)
--
-- 1. 가게 자리 여러 종류: shops.booking_seats = [{id, name, count, day_cap}] (비면 옛 booking_capacity 하나)
--    작업 사이 여유: shops.booking_buffer (분)
-- 2. 가격표 작업마다 쓰는 자리(seat), 맡겨 두는 일(drop_off: 접수 한 칸만 잡음), 보통 며칠(ready_days)
-- 3. 예약은 가격표에서 자리·방식을 받아 적는다 (손님이 못 바꿈)
-- 4. 예약 없이 들어온 일(현장 접수 + 사장님 직접 접수)도 자리를 잡는다: job_holds
--    완료 알림을 보낸 일은 시간은 놓아 주고 하루 최대 건수에만 들어간다
-- 5. booking_fits: 같은 자리끼리만 세고, 여유 시간까지 잡고, 하루 최대를 본다 (앱 booking.ts slotsFor 와 같은 식)
-- 6. market_busy: 자리·방식·도착(done)한 예약·완료된 현장 일까지 내준다 (손님 앱이 서버와 같은 빈 시간을 보게)

-- ── 1. 자리 ──────────────────────────────────────────────
create or replace function public.seats_ok(j jsonb) returns boolean
language sql immutable set search_path = '' as $$
  select jsonb_typeof(j) = 'array'
    and jsonb_array_length(j) <= 4
    and not exists (
      select 1 from jsonb_array_elements(j) e
      where case
        when jsonb_typeof(e) <> 'object' then true
        when coalesce(e ->> 'id', '') !~ '^[a-z0-9_-]{1,20}$' then true
        when char_length(btrim(coalesce(e ->> 'name', ''))) not between 1 and 12 then true
        when jsonb_typeof(e -> 'count') is distinct from 'number' then true
        when (e ->> 'count')::numeric not between 1 and 30 or (e ->> 'count')::numeric <> trunc((e ->> 'count')::numeric) then true
        when e -> 'day_cap' is null or jsonb_typeof(e -> 'day_cap') = 'null' then false
        when jsonb_typeof(e -> 'day_cap') <> 'number' then true
        else (e ->> 'day_cap')::numeric not between 1 and 50 or (e ->> 'day_cap')::numeric <> trunc((e ->> 'day_cap')::numeric)
      end
    )
    and (select count(distinct e ->> 'id') from jsonb_array_elements(j) e) = jsonb_array_length(j);
$$;

alter table public.shops
  add column booking_seats jsonb not null default '[]' check (public.seats_ok(booking_seats)),
  add column booking_buffer smallint not null default 0 check (booking_buffer between 0 and 120);
grant update (booking_seats, booking_buffer) on public.shops to authenticated;

alter table public.shop_menu
  add column seat text check (seat ~ '^[a-z0-9_-]{1,20}$'),
  add column drop_off boolean not null default false,
  add column ready_days smallint not null default 0 check (ready_days between 0 and 60);

alter table public.bookings
  add column seat text,
  add column drop_off boolean not null default false,
  add column ready_days smallint not null default 0;

-- 이 가게의 실제 자리 id (모르는 id·빈 값이면 첫 자리, 자리가 없으면 'main')
create or replace function public.seat_of(p_seats jsonb, p_seat text) returns text
language sql immutable set search_path = '' as $$
  select coalesce(
    (select e ->> 'id' from jsonb_array_elements(coalesce(p_seats, '[]')) e where e ->> 'id' = p_seat limit 1),
    coalesce(p_seats, '[]') -> 0 ->> 'id',
    'main');
$$;
-- 자리 개수·하루 최대 (자리가 없으면 옛 booking_capacity)
create or replace function public.seat_cap(p_seats jsonb, p_cap int, p_seat text, out cnt int, out day_cap int)
language sql immutable set search_path = '' as $$
  select coalesce((x ->> 'count')::int, greatest(p_cap, 1)), (x ->> 'day_cap')::int
  from (select (select e from jsonb_array_elements(coalesce(p_seats, '[]')) e where e ->> 'id' = public.seat_of(p_seats, p_seat) limit 1) as x) q;
$$;

-- ── 4. 예약 없이 들어온 일이 잡은 자리 ──────────────────────
-- 접수 시각을 칸에 맞춰 내리고, 가격표(이름이 같은 작업)의 걸리는 시간만큼 (최소 한 칸, 맡겨 두는 일은 한 칸).
create function public.job_holds(p_shop uuid, p_date date)
returns table (job_id uuid, shop_id uuid, start_m integer, end_m integer, seat text, drop_off boolean, count_only boolean)
language sql stable security definer set search_path = '' as $$
  select j.id, j.shop_id, st.a,
         case when coalesce(m.drop_off, false) then st.a + s.booking_slot
              else least(public.hm(x.t::time) + greatest(coalesce(nullif(j.minutes, 0), m.minutes, 0), s.booking_slot), 1440) end,
         m.seat, coalesce(m.drop_off, false), (j.stage >= 3 or j.closed_offline_at is not null)
  from public.jobs j
  join public.shops s on s.id = j.shop_id
  cross join lateral (select j.created_at at time zone 'Asia/Seoul' as t) x
  cross join lateral (select (public.hm(x.t::time) / s.booking_slot) * s.booking_slot as a) st
  left join lateral (
    select mm.seat, mm.drop_off, mm.minutes from public.shop_menu mm
    where mm.shop_id = j.shop_id and mm.name = j.service order by mm.sort limit 1
  ) m on true
  where (p_shop is null or j.shop_id = p_shop) and j.booking_id is null and x.t::date = p_date;
$$;
revoke all on function public.job_holds(uuid, date) from public, anon, authenticated;
create index if not exists jobs_no_booking_idx on public.jobs (shop_id, created_at) where booking_id is null;

-- ── 5. 예약 시간 확인 ──────────────────────────────────────
drop function if exists public.booking_fits(uuid, date, time, int, uuid);
create function public.booking_fits(
  p_shop uuid, p_date date, p_time time, p_minutes int, p_except uuid default null, p_seat text default null, p_drop boolean default null
) returns boolean language plpgsql stable security definer set search_path = '' as $$
declare
  s public.shops;
  h jsonb;
  local_now timestamp := now() at time zone 'Asia/Seoul';
  slot int;
  buf int;
  sid text;
  cnt int;
  cap_day int;
  drp boolean;
  need int;
  need_hold int;
  start_m int := public.hm(p_time);
  open_m int;
  close_m int;
  mm int;
  used int;
  n int;
begin
  select * into s from public.shops where id = p_shop;
  if not found then return false; end if;
  -- 옮기는 예약은 자기 자리·방식 그대로
  if p_seat is null and p_drop is null and p_except is not null then
    select b.seat, b.drop_off into p_seat, p_drop from public.bookings b where b.id = p_except;
  end if;
  slot := s.booking_slot;
  buf := coalesce(s.booking_buffer, 0);
  drp := coalesce(p_drop, false);
  sid := public.seat_of(s.booking_seats, p_seat);
  select c.cnt, c.day_cap into cnt, cap_day from public.seat_cap(s.booking_seats, s.booking_capacity, sid) c;
  need := case when drp then 1 else greatest(1, ceil(greatest(p_minutes, 0)::numeric / slot)::int) end;
  need_hold := case when drp then 1 else greatest(1, ceil((greatest(p_minutes, 0) + buf)::numeric / slot)::int) end;
  if p_date + p_time < local_now + interval '30 minutes' then return false; end if;
  if p_date > local_now::date + s.booking_days then return false; end if;
  h := s.hours -> (extract(isodow from p_date)::int - 1);
  if h is null or (h ->> 'closed')::boolean then return false; end if;
  open_m := public.hm((h ->> 'open')::time);
  close_m := public.hm((h ->> 'close')::time);
  if start_m < open_m or (start_m - open_m) % slot <> 0 then return false; end if;
  if start_m + need * slot > close_m then return false; end if;

  -- 하루 최대
  if cap_day is not null then
    select count(*) into n from (
      select 1 from public.bookings b
      where b.shop_id = p_shop and b.id is distinct from p_except and b.date = p_date
        and (b.status in ('requested', 'confirmed', 'done') or (b.status = 'proposed' and b.from_confirmed))
        and public.seat_of(s.booking_seats, b.seat) = sid
      union all
      select 1 from public.bookings b
      where b.shop_id = p_shop and b.id is distinct from p_except and b.status = 'proposed'
        and b.proposed_date = p_date and b.date <> p_date
        and public.seat_of(s.booking_seats, b.seat) = sid
      union all
      select 1 from public.job_holds(p_shop, p_date) w where public.seat_of(s.booking_seats, w.seat) = sid
    ) q;
    if n >= cap_day then return false; end if;
  end if;

  for k in 0 .. greatest(need, need_hold) - 1 loop
    mm := start_m + k * slot;
    if k < need then
      if s.booking_break_from is not null and public.hm(s.booking_break_from) <= mm and mm < public.hm(s.booking_break_to)
         and (k = 0 or need * slot < 240) then return false; end if;
      if exists (
        select 1 from public.shop_blocks x
        where x.shop_id = p_shop and x.date = p_date
          and (x.from_time is null or (public.hm(x.from_time) <= mm and mm < public.hm(x.to_time)))
      ) then return false; end if;
    elsif mm >= close_m then
      exit;
    end if;
    select count(*) into used from (
      select public.hm(b.time) as a,
             public.hm(b.time) + case when b.drop_off then slot else greatest(1, ceil((greatest(b.minutes, 0) + buf)::numeric / slot)::int) * slot end as z
      from public.bookings b
      where b.shop_id = p_shop and b.id is distinct from p_except and b.date = p_date
        and (b.status in ('requested', 'confirmed', 'done') or (b.status = 'proposed' and b.from_confirmed))
        and public.seat_of(s.booking_seats, b.seat) = sid
      union all
      select public.hm(b.proposed_time),
             public.hm(b.proposed_time) + case when b.drop_off then slot else greatest(1, ceil((greatest(b.minutes, 0) + buf)::numeric / slot)::int) * slot end
      from public.bookings b
      where b.shop_id = p_shop and b.id is distinct from p_except and b.status = 'proposed' and b.proposed_date = p_date
        and (b.proposed_date + b.proposed_time) >= local_now
        and public.seat_of(s.booking_seats, b.seat) = sid
      union all
      select w.start_m,
             w.start_m + case when w.drop_off then slot else greatest(1, ceil((w.end_m - w.start_m + buf)::numeric / slot)::int) * slot end
      from public.job_holds(p_shop, p_date) w
      where not w.count_only and public.seat_of(s.booking_seats, w.seat) = sid
    ) x
    where x.a <= mm and mm < x.z;
    if used >= cnt then return false; end if;
  end loop;
  return true;
end;
$$;
revoke execute on function public.booking_fits(uuid, date, time, int, uuid, text, boolean) from public, anon;
grant execute on function public.booking_fits(uuid, date, time, int, uuid, text, boolean) to authenticated;

-- ── 3. 예약은 가격표에서 자리·방식을 받아 적는다 ──────────────────
create or replace function public.bookings_before_insert() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  m public.shop_menu;
  s public.shops;
  noshows int;
begin
  new.customer_id := auth.uid();
  select phone into new.customer_phone from auth.users where id = new.customer_id;
  if new.customer_phone is null or new.customer_phone = '' then
    raise exception '휴대폰 번호 인증 뒤에 예약할 수 있어요.';
  end if;
  select * into m from public.shop_menu where id = new.menu_id and shop_id = new.shop_id;
  if not found then raise exception '가격표에 있는 작업을 골라 주세요.'; end if;
  new.service := m.name;
  new.price := m.price;
  new.price_from := m.price_from;
  new.minutes := m.minutes;
  new.seat := m.seat;
  new.drop_off := m.drop_off;
  new.ready_days := case when m.drop_off then m.ready_days else 0 end;
  -- 같은 가게·같은 날 예약끼리 줄을 세운다 (긴 작업은 여러 칸을 차지하므로 날 단위)
  perform pg_advisory_xact_lock(hashtext(new.shop_id::text || new.date::text));
  if not public.booking_fits(new.shop_id, new.date, new.time, new.minutes, null, new.seat, new.drop_off) then
    raise exception '그 시간은 예약할 수 없어요. 다른 시간을 골라 주세요.';
  end if;
  select * into s from public.shops where id = new.shop_id;
  select count(*) into noshows from public.bookings
    where shop_id = new.shop_id and customer_id = new.customer_id and status = 'noshow';
  new.status := case when s.booking_auto and not (s.booking_noshow_guard and noshows >= 2) then 'confirmed' else 'requested' end;
  new.proposed_date := null;
  new.proposed_time := null;
  new.from_confirmed := false;
  new.reason := null;
  new.cancelled_by := null;
  new.job_id := null;
  new.created_at := now();
  new.updated_at := now();
  return new;
end;
$$;

create or replace function public.free_slots(p_shop uuid, p_date date, p_menu uuid)
returns setof time language plpgsql stable security definer set search_path = '' as $$
declare
  s public.shops;
  m public.shop_menu;
  h jsonb;
  t time;
begin
  select * into s from public.shops where id = p_shop;
  select * into m from public.shop_menu where id = p_menu and shop_id = p_shop;
  if s is null or m is null then return; end if;
  h := s.hours -> (extract(isodow from p_date)::int - 1);
  if h is null or (h ->> 'closed')::boolean then return; end if;
  t := (h ->> 'open')::time;
  while t < (h ->> 'close')::time loop
    if public.booking_fits(p_shop, p_date, t, m.minutes, null, m.seat, m.drop_off) then return next t; end if;
    t := t + make_interval(mins => s.booking_slot);
    exit when t = '00:00';
  end loop;
end;
$$;

-- ── 6. 손님 앱이 빈 시간을 계산할 때 쓰는 목록 ──────────────────
drop function if exists public.market_busy();
create function public.market_busy()
returns table (
  id uuid, shop_id uuid, date date, "time" time, minutes integer, status text, proposed_date date, proposed_time time,
  from_confirmed boolean, seat text, drop_off boolean, count_only boolean
)
language sql stable security definer set search_path = '' as $$
  select b.id, b.shop_id, b.date, b.time, b.minutes, b.status, b.proposed_date, b.proposed_time,
         b.from_confirmed, b.seat, b.drop_off, false
  from public.bookings b
  where b.status in ('requested', 'proposed', 'confirmed', 'done')
    and b.date between (now() at time zone 'Asia/Seoul')::date and (now() at time zone 'Asia/Seoul')::date + 31
  union all
  select w.job_id, w.shop_id, (now() at time zone 'Asia/Seoul')::date, make_time(w.start_m / 60, w.start_m % 60, 0), w.end_m - w.start_m, 'done',
         null::date, null::time, false, w.seat, w.drop_off, w.count_only
  from public.job_holds(null, (now() at time zone 'Asia/Seoul')::date) w;
$$;
revoke all on function public.market_busy() from public, anon;
grant execute on function public.market_busy() to authenticated;
