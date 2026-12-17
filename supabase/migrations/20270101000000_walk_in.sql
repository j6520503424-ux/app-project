-- 예약 없이 온 손님: 가게 QR을 찍고 자기 폰에서 접수한다 (사장님은 입력하지 않는다).
--  1. jobs.walk_in: 가게 QR로 들어온 접수 표시 (서버만 쓴다)
--  2. walk_in(): 손님이 가격표에서 작업을 골라 접수 → 맡은 일(0단계)
--  3. drop_walk_in(): 아직 맡기 전(사진·추가금·결제 없음)이면 손님은 취소, 사장님은 지울 수 있다
--  4. shop_card(): 로그인 없이 QR 웹 페이지(matgim.app/s/…)에 가게 이름만 보여 준다
--  5. 예약 칸 잠그기: 현장 접수는 접수한 시각부터 가격표의 걸리는 시간만큼 자리를 차지한다
--     (완료 알림을 보내거나 접수를 지우면 풀린다). 앱 예약은 그 칸에 들어갈 수 없다.

alter table public.jobs add column walk_in boolean not null default false;
-- 가격표의 걸리는 시간(분). 현장 접수가 예약 칸을 얼마나 잡는지에 쓴다.
alter table public.jobs add column minutes integer not null default 0 check (minutes between 0 and 1440);

-- ── 2. 접수 ────────────────────────────────────────────────
create function public.walk_in(p_shop uuid, p_menu uuid, p_item text, p_request text default '')
returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  me uuid := (select auth.uid());
  ph text;
  s public.shops;
  m public.shop_menu;
  j uuid;
  item text := btrim(coalesce(p_item, ''));
  req text := btrim(coalesce(p_request, ''));
begin
  if me is null then raise exception '다시 로그인해 주세요.'; end if;
  select public.kr_phone(phone) into ph from auth.users where id = me;
  if coalesce(ph, '') !~ '^01[016789][0-9]{7,8}$' then raise exception '휴대폰 번호 인증 뒤에 접수할 수 있어요.'; end if;

  select * into s from public.shops where id = p_shop;
  if not found or s.closed_at is not null then raise exception '가게를 찾지 못했어요.'; end if;
  if s.owner_id = me then raise exception '내 가게에는 손님으로 접수할 수 없어요.'; end if;

  select * into m from public.shop_menu where id = p_menu and shop_id = p_shop;
  if not found then raise exception '가격표에서 작업을 골라 주세요.'; end if;
  if item = '' then raise exception '맡기는 것을 적어 주세요.'; end if;
  if char_length(item) > 60 then raise exception '맡기는 것은 60자까지 적을 수 있어요.'; end if;
  if char_length(req) > 200 then raise exception '요청은 200자까지 적을 수 있어요.'; end if;

  -- 같은 가게에 아직 맡기 전인 접수가 있으면 새로 만들지 않고 그것을 돌려준다 (두 번 누름·다시 찍음)
  select id into j from public.jobs
   where shop_id = p_shop and customer_id = me and walk_in and stage = 0 and created_at > now() - interval '12 hours'
   order by created_at desc limit 1;
  if j is not null then return j; end if;

  -- 장난 접수 막기: 하루에 5건까지
  if (select count(*) from public.jobs where customer_id = me and walk_in and created_at > now() - interval '1 day') >= 5 then
    raise exception '오늘은 더 접수할 수 없어요. 가게에 말씀해 주세요.';
  end if;

  insert into public.jobs (shop_id, customer_phone, customer_id, item, service, base_price, note, stage, walk_in, minutes)
  values (p_shop, ph, me, item, m.name, m.price, req, 0, true, m.minutes)
  returning id into j;
  insert into public.job_events (job_id, text) values (j, '손님이 가게 QR로 접수');
  return j;
end;
$$;
revoke all on function public.walk_in(uuid, uuid, text, text) from public, anon;
grant execute on function public.walk_in(uuid, uuid, text, text) to authenticated;

-- ── 3. 맡기 전 취소·지우기 ──────────────────────────────────
create function public.drop_walk_in(p_job uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare
  me uuid := (select auth.uid());
  jb public.jobs;
  boss boolean;
begin
  select * into jb from public.jobs where id = p_job for update;
  if not found then raise exception '접수를 찾지 못했어요.'; end if;
  boss := public.my_shop(jb.shop_id);
  if not (boss or jb.customer_id = me) then raise exception '접수를 찾지 못했어요.'; end if;
  if not jb.walk_in or jb.stage <> 0
     or exists (select 1 from public.job_photos where job_id = p_job)
     or exists (select 1 from public.job_extras where job_id = p_job)
     or exists (select 1 from public.payments where job_id = p_job)
     or exists (select 1 from public.payment_orders where job_id = p_job) then
    raise exception '이미 맡은 일이라 취소할 수 없어요.';
  end if;
  delete from public.jobs where id = p_job;
end;
$$;
revoke all on function public.drop_walk_in(uuid) from public, anon;
grant execute on function public.drop_walk_in(uuid) to authenticated;

-- ── 4. QR 웹 페이지용 가게 이름 ──────────────────────────────
-- 로그인 전에도 부를 수 있으므로 손님에게 이미 보이는 것(이름·업종·주소 앞부분)만 준다.
create function public.shop_card(p_shop uuid)
returns table (name text, industry text, address text)
language sql stable security definer set search_path = '' as $$
  select s.name, s.industry, s.address from public.shops s where s.id = p_shop and s.closed_at is null;
$$;
revoke all on function public.shop_card(uuid) from public;
grant execute on function public.shop_card(uuid) to anon, authenticated;

-- ── 5. 예약 칸 잠그기 ──────────────────────────────────────
-- 아직 끝나지 않은(완료 알림 전) 현장 접수가 그날 차지하는 칸: 접수 시각을 칸에 맞춰 내리고, 걸리는 시간만큼(최소 한 칸).
create function public.walk_in_holds(p_shop uuid, p_date date)
returns table (job_id uuid, shop_id uuid, start_m integer, end_m integer)
language sql stable security definer set search_path = '' as $$
  select j.id, j.shop_id,
         (public.hm(x.t::time) / s.booking_slot) * s.booking_slot,
         least(public.hm(x.t::time) + greatest(j.minutes, s.booking_slot), 1440)
  from public.jobs j
  join public.shops s on s.id = j.shop_id
  cross join lateral (select j.created_at at time zone 'Asia/Seoul' as t) x
  where (p_shop is null or j.shop_id = p_shop) and j.walk_in and j.stage < 3 and x.t::date = p_date;
$$;
revoke all on function public.walk_in_holds(uuid, date) from public, anon, authenticated;
create index jobs_walk_in_open_idx on public.jobs (shop_id, created_at) where walk_in and stage < 3;

-- 예약 시간 확인에 현장 접수를 더한다 (나머지는 20261222 그대로)
create or replace function public.booking_fits(p_shop uuid, p_date date, p_time time, p_minutes int, p_except uuid default null)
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
      select public.hm(b.time) as a, public.hm(b.time) + greatest(1, ceil(greatest(b.minutes, 0)::numeric / slot)::int) * slot as z
      from public.bookings b
      where b.shop_id = p_shop and b.id is distinct from p_except and b.date = p_date
        and (b.status in ('requested', 'confirmed', 'done') or (b.status = 'proposed' and b.from_confirmed))
      union all
      select public.hm(b.proposed_time), public.hm(b.proposed_time) + greatest(1, ceil(greatest(b.minutes, 0)::numeric / slot)::int) * slot
      from public.bookings b
      where b.shop_id = p_shop and b.id is distinct from p_except and b.status = 'proposed' and b.proposed_date = p_date
      union all
      select w.start_m, w.end_m from public.walk_in_holds(p_shop, p_date) w
    ) x
    where x.a <= mm and mm < x.z;
    if used >= s.booking_capacity then return false; end if;
  end loop;
  return true;
end;
$$;

-- 손님 앱이 빈 시간을 계산할 때 쓰는 목록에 현장 접수 자리를 더한다 (누구 것인지는 안 보임)
create or replace function public.market_busy()
returns table (id uuid, shop_id uuid, date date, "time" time, minutes integer, status text, proposed_date date, proposed_time time)
language sql stable security definer set search_path = '' as $$
  select b.id, b.shop_id, b.date, b.time, b.minutes, b.status, b.proposed_date, b.proposed_time
  from public.bookings b
  where b.status in ('requested', 'proposed', 'confirmed')
    and b.date between (now() at time zone 'Asia/Seoul')::date and (now() at time zone 'Asia/Seoul')::date + 31
  union all
  select w.job_id, w.shop_id, (now() at time zone 'Asia/Seoul')::date, make_time(w.start_m / 60, w.start_m % 60, 0), w.end_m - w.start_m, 'confirmed', null::date, null::time
  from public.walk_in_holds(null, (now() at time zone 'Asia/Seoul')::date) w;
$$;
