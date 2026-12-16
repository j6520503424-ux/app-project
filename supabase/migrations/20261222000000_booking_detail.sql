-- 예약 관리 자세히: 작업 시간만큼 자리 차지, 쉬는 시간·막은 시간, 답 기한(자동 취소),
-- 확정 뒤 시간 바꾸기, 노쇼 손님 막기, 손님 메모, 손님 알림 설정.
-- 앱의 packages/core/src/biz/booking.ts 와 같은 규칙.

-- ── 가게 예약 설정 ──────────────────────────────────────────
alter table public.shops
  add column booking_break_from time,
  add column booking_break_to time,
  add column booking_reply_hours smallint not null default 3 check (booking_reply_hours in (1, 3, 12)),
  add column booking_remind_day_before boolean not null default true,
  add column booking_remind_hour_before boolean not null default true,
  add column booking_noshow_guard boolean not null default true,
  add constraint shops_booking_break_check check (
    (booking_break_from is null) = (booking_break_to is null)
    and (booking_break_from is null or booking_break_from < booking_break_to)
  );

grant update (booking_break_from, booking_break_to, booking_reply_hours, booking_remind_day_before, booking_remind_hour_before, booking_noshow_guard)
  on public.shops to authenticated;

-- ── 막아 둔 시간 (사장님만 봄. 손님에게는 예약 마감으로만) ────────────
create table public.shop_blocks (
  id uuid primary key default gen_random_uuid(),
  shop_id uuid not null references public.shops (id) on delete cascade,
  date date not null,
  from_time time,
  to_time time,
  reason text not null default '' check (char_length(reason) <= 40),
  created_at timestamptz not null default now(),
  check ((from_time is null) = (to_time is null)),
  check (from_time is null or from_time < to_time)
);
create index shop_blocks_shop_idx on public.shop_blocks (shop_id, date);
alter table public.shop_blocks enable row level security;
grant select, insert, delete on public.shop_blocks to authenticated;
create policy "내 막은 시간" on public.shop_blocks for all to authenticated
  using (public.my_shop(shop_id)) with check (public.my_shop(shop_id));

-- ── 손님 메모 (사장님만 봄) ─────────────────────────────────
create table public.customer_notes (
  shop_id uuid not null references public.shops (id) on delete cascade,
  customer_phone text not null,
  memo text not null check (char_length(memo) between 1 and 200),
  updated_at timestamptz not null default now(),
  primary key (shop_id, customer_phone)
);
alter table public.customer_notes enable row level security;
grant select, insert, update, delete on public.customer_notes to authenticated;
create policy "내 손님 메모" on public.customer_notes for all to authenticated
  using (public.my_shop(shop_id)) with check (public.my_shop(shop_id));

-- ── 예약 ───────────────────────────────────────────────────
alter table public.bookings
  add column from_confirmed boolean not null default false,
  drop constraint bookings_cancelled_by_check,
  add constraint bookings_cancelled_by_check check (cancelled_by in ('customer', 'owner', 'auto'));
create index bookings_phone_idx on public.bookings (shop_id, customer_phone);

-- "HH:MM" → 하루 중 분
create function public.hm(t time) returns int language sql immutable as $$
  select (extract(hour from t) * 60 + extract(minute from t))::int;
$$;

drop function public.booking_slot_free(uuid, date, time, uuid);
drop function public.booking_time_ok(uuid, date, time);

-- 그 시간에 그 작업(분)을 시작할 수 있는지.
-- 작업이 차지하는 칸이 모두 영업시간 안이고, 쉬는 시간·막은 시간이 아니고, 칸마다 자리가 남아야 한다.
create function public.booking_fits(p_shop uuid, p_date date, p_time time, p_minutes int, p_except uuid default null)
returns boolean language plpgsql stable security definer set search_path = '' as $$
declare
  s public.shops;
  h jsonb;
  local_now timestamp := now() at time zone 'Asia/Seoul';
  slot int;
  need int;
  start_m int := public.hm(p_time);
  open_m int;
  close_m int;
  mm int;
  used int;
begin
  select * into s from public.shops where id = p_shop;
  if not found then return false; end if;
  slot := s.booking_slot;
  need := greatest(1, ceil(greatest(p_minutes, 0)::numeric / slot)::int);
  if p_date + p_time < local_now + interval '30 minutes' then return false; end if;
  if p_date > local_now::date + s.booking_days then return false; end if;
  h := s.hours -> (extract(isodow from p_date)::int - 1);
  if h is null or (h ->> 'closed')::boolean then return false; end if;
  open_m := public.hm((h ->> 'open')::time);
  close_m := public.hm((h ->> 'close')::time);
  if start_m < open_m or (start_m - open_m) % slot <> 0 then return false; end if;
  if start_m + need * slot > close_m then return false; end if;
  for k in 0 .. need - 1 loop
    mm := start_m + k * slot;
    if s.booking_break_from is not null and public.hm(s.booking_break_from) <= mm and mm < public.hm(s.booking_break_to) then return false; end if;
    if exists (
      select 1 from public.shop_blocks x
      where x.shop_id = p_shop and x.date = p_date
        and (x.from_time is null or (public.hm(x.from_time) <= mm and mm < public.hm(x.to_time)))
    ) then return false; end if;
    select count(*) into used from (
      select b.time as t, b.minutes from public.bookings b
      where b.shop_id = p_shop and b.id is distinct from p_except and b.date = p_date
        and (b.status in ('requested', 'confirmed', 'done') or (b.status = 'proposed' and b.from_confirmed))
      union all
      select b.proposed_time, b.minutes from public.bookings b
      where b.shop_id = p_shop and b.id is distinct from p_except and b.status = 'proposed' and b.proposed_date = p_date
    ) x
    where public.hm(x.t) <= mm and mm < public.hm(x.t) + greatest(1, ceil(greatest(x.minutes, 0)::numeric / slot)::int) * slot;
    if used >= s.booking_capacity then return false; end if;
  end loop;
  return true;
end;
$$;
revoke execute on function public.booking_fits(uuid, date, time, int, uuid) from public, anon;
grant execute on function public.booking_fits(uuid, date, time, int, uuid) to authenticated;

-- 손님 앱이 날짜를 고르면 시작할 수 있는 시간만 돌려준다 (막은 이유는 안 보임).
create function public.free_slots(p_shop uuid, p_date date, p_menu uuid)
returns setof time language plpgsql stable security definer set search_path = '' as $$
declare
  s public.shops;
  h jsonb;
  mins int;
  t time;
begin
  select * into s from public.shops where id = p_shop;
  select minutes into mins from public.shop_menu where id = p_menu and shop_id = p_shop;
  if s is null or mins is null then return; end if;
  h := s.hours -> (extract(isodow from p_date)::int - 1);
  if h is null or (h ->> 'closed')::boolean then return; end if;
  t := (h ->> 'open')::time;
  while t < (h ->> 'close')::time loop
    if public.booking_fits(p_shop, p_date, t, mins) then return next t; end if;
    t := t + make_interval(mins => s.booking_slot);
    exit when t = '00:00';
  end loop;
end;
$$;
revoke execute on function public.free_slots(uuid, date, uuid) from public, anon;
grant execute on function public.free_slots(uuid, date, uuid) to authenticated;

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
  -- 같은 가게·같은 날 예약끼리 줄을 세운다 (긴 작업은 여러 칸을 차지하므로 날 단위)
  perform pg_advisory_xact_lock(hashtext(new.shop_id::text || new.date::text));
  if not public.booking_fits(new.shop_id, new.date, new.time, new.minutes) then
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


-- 누가 어떤 상태로 바꿀 수 있는지
--  사장님: 요청 → 확정 / 거절(이유) / 시간 제안
--          확정 → 시간 제안(손님이 거절하면 원래 시간) / 취소(이유) / 노쇼
--          제안 → 취소(이유) · 확정에서 온 제안은 거두기(→ 확정, 원래 시간)
--  손님:   요청·확정·제안 → 취소
--          제안 → 확정 (proposed_date를 그대로 두면 바뀐 시간으로, null로 보내면 원래 시간 유지 — 확정에서 온 제안만)
create or replace function public.bookings_before_update() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  me uuid := auth.uid();
  owner boolean := public.my_shop(old.shop_id);
  move text := old.status || '>' || new.status;
begin
  if me is null or current_setting('matgim.check_in', true) = 'on' then
    new.updated_at := now();
    return new;
  end if;
  if new.status = old.status then raise exception '예약 상태를 바꿀 때만 고칠 수 있어요.'; end if;
  if owner and move in ('requested>confirmed', 'requested>declined', 'requested>proposed', 'confirmed>proposed', 'confirmed>cancelled', 'confirmed>noshow', 'proposed>cancelled', 'proposed>confirmed') then
    if new.status = 'proposed' then
      if new.proposed_date is null or new.proposed_time is null then raise exception '바꿀 시간을 골라 주세요.'; end if;
      perform pg_advisory_xact_lock(hashtext(old.shop_id::text || new.proposed_date::text));
      if not public.booking_fits(old.shop_id, new.proposed_date, new.proposed_time, old.minutes, old.id) then
        raise exception '그 시간으로는 바꿀 수 없어요.';
      end if;
      new.from_confirmed := old.status = 'confirmed';
    elsif move = 'proposed>confirmed' then
      if not old.from_confirmed then raise exception '손님이 수락해야 확정돼요.'; end if;
      new.proposed_date := null;
      new.proposed_time := null;
      new.from_confirmed := false;
      new.reason := null;
    else
      new.proposed_date := case when new.status = 'cancelled' then null else old.proposed_date end;
      new.proposed_time := case when new.status = 'cancelled' then null else old.proposed_time end;
      new.from_confirmed := false;
    end if;
    if new.status in ('declined', 'cancelled') and coalesce(new.reason, '') = '' then raise exception '이유를 골라 주세요.'; end if;
    if new.status = 'cancelled' then new.cancelled_by := 'owner'; end if;
  elsif old.customer_id = me and move in ('requested>cancelled', 'confirmed>cancelled', 'proposed>cancelled', 'proposed>confirmed') then
    if move = 'proposed>confirmed' then
      if new.proposed_date is not null then
        -- 바뀐 시간을 받아들임
        new.date := old.proposed_date;
        new.time := old.proposed_time;
      elsif not old.from_confirmed then
        raise exception '바뀐 시간을 거절하려면 예약을 취소해 주세요.';
      end if;
      new.reason := null;
    end if;
    new.proposed_date := null;
    new.proposed_time := null;
    new.from_confirmed := false;
    if new.status = 'cancelled' then new.cancelled_by := 'customer'; end if;
  else
    raise exception '이 예약을 그렇게 바꿀 수 없어요.';
  end if;
  new.updated_at := now();
  return new;
end;
$$;

-- 답 기한이 지난 요청은 자동 취소. pg_cron이 있으면 5분마다 돈다.
create function public.expire_booking_requests() returns int
language sql security definer set search_path = '' as $$
  with x as (
    update public.bookings b set status = 'cancelled', cancelled_by = 'auto', reason = '사장님이 답 기한 안에 답하지 못했어요'
    from public.shops s
    where s.id = b.shop_id and b.status = 'requested'
      and b.created_at + make_interval(hours => s.booking_reply_hours) < now()
    returning 1
  )
  select count(*)::int from x;
$$;
revoke execute on function public.expire_booking_requests() from public, anon, authenticated;

do $$
begin
  if exists (select 1 from pg_extension where extname = 'pg_cron') then
    perform cron.schedule('expire-booking-requests', '*/5 * * * *', 'select public.expire_booking_requests()');
  end if;
end;
$$;
