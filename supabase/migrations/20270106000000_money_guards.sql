-- 돈·규칙 빈틈 막기 (출시 전 점검에서 찾은 것)
-- 1. 정산 묶기가 동시에 두 번 돌아도 한 번만 더한다
-- 2. 같은 포인트를 두 결제에 쓰지 못한다
-- 3. 사장님이 자기 가게 일에 손님으로 붙거나, 결제·후기를 하지 못한다 (단골·후기 수에서도 뺀다)
-- 4. 맡을 때 기록을 보낸 뒤에는 기본 금액을 바꾸지 못한다 (바꾸려면 추가 작업 → 손님 동의)
-- 5. 단계는 한 칸씩 앞으로만, 결제된 일은 되돌리지 못하고, 새 일은 0단계로만 만든다
-- 6. 탈퇴 뒤 같은 번호로 다시 가입해 초대 포인트를 또 받지 못한다. 초대 한도는 지워지지 않는 적립 기록으로 센다
-- 7. 전액 환불된 결제에는 후기 포인트가 없고, 후기도 쓰지 못한다
-- 8. 맡김이 '환불 없음'으로 끝낸 일은 앱에서 다시 요청하지 못한다 (고객센터로)
-- 9. 노쇼: 시간 바꾸기도 노쇼 규칙을 따르고, 지난 예약은 앱에서 취소 못 하고, 노쇼 표시는 예약 시간이 지나야
-- 10. 긴 작업(4시간 이상)은 쉬는 시간을 넘어 이어질 수 있다 (앱 booking.ts 의 LONG_JOB 과 같게)
-- 11. 남의 포인트 잔액은 볼 수 없다

-- ── 1. 정산 묶기: 한 번에 하나만 ─────────────────────────────
create or replace function public.build_payouts(p_day date default null) returns integer
language plpgsql security definer set search_path = '' as $$
declare
  d date := coalesce(p_day, (now() at time zone 'Asia/Seoul')::date);
  s record;
  pid uuid;
  acc public.shop_payout_accounts;
  n integer := 0;
begin
  -- 자동(pg_cron)과 수동(payouts-run)이 겹쳐도 앞의 것이 끝난 뒤에, 그때 남은 것만 묶는다
  perform pg_advisory_xact_lock(hashtext('matgim.build_payouts'));
  for s in
    with items as (
      select jb.shop_id, pm.payout_on, pm.payout as amount, 1 as cnt
      from public.payments pm join public.jobs jb on jb.id = pm.job_id
      where pm.payout_id is null and pm.payout_on <= d
      union all
      select jb.shop_id, rf.payout_on, -rf.payout_back, 0
      from public.refunds rf join public.jobs jb on jb.id = rf.job_id
      where rf.status = 'refunded' and rf.payout_id is null and rf.payout_on <= d
    )
    select shop_id, max(payout_on) as payout_on, sum(amount)::integer as amount, sum(cnt)::integer as cnt
    from items group by shop_id
  loop
    if s.amount <= 0 then continue; end if;
    select * into acc from public.shop_payout_accounts where shop_id = s.shop_id;
    insert into public.payouts (shop_id, payout_on, amount, count, status, bank, account, holder)
    values (s.shop_id, s.payout_on, s.amount, s.cnt, case when acc.account is null then 'held' else 'ready' end, acc.bank, acc.account, acc.holder)
    on conflict (shop_id, payout_on) do update set amount = public.payouts.amount + excluded.amount, count = public.payouts.count + excluded.count
    returning id into pid;
    update public.payments pm set payout_id = pid
    from public.jobs jb where jb.id = pm.job_id and jb.shop_id = s.shop_id and pm.payout_id is null and pm.payout_on <= d;
    update public.refunds rf set payout_id = pid
    from public.jobs jb where jb.id = rf.job_id and jb.shop_id = s.shop_id and rf.status = 'refunded' and rf.payout_id is null and rf.payout_on <= d;
    n := n + 1;
  end loop;
  return n;
end;
$$;
revoke all on function public.build_payouts(date) from public, anon, authenticated;

-- ── 11. 포인트 잔액: 손님은 자기 것만 ─────────────────────────
-- 부른 사람 권한으로 돈다: 손님이 직접 부르면 '내 포인트 내역' 규칙으로 자기 줄만 보이고,
-- 다른 서버 함수(security definer) 안에서 부르면 함수 주인 권한이라 그대로 센다.
create or replace function public.point_balance(u uuid) returns integer
language sql stable security invoker set search_path = '' as $$
  select coalesce(sum(amount), 0)::integer from public.point_ledger
  where user_id = u and (amount < 0 or available_at <= now());
$$;

-- 가게 주인인가 (사장님 본인)
create function public.is_shop_owner(p_shop uuid, p_user uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select p_user is not null and exists (select 1 from public.shops where id = p_shop and owner_id = p_user);
$$;
revoke all on function public.is_shop_owner(uuid, uuid) from public, anon, authenticated;

-- ── 3. 자기 가게 일에 손님으로 붙지 않는다 ─────────────────────
create or replace function public.zz_norm_customer() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  new.customer_phone := public.kr_phone(new.customer_phone);
  if tg_table_name = 'jobs' and new.customer_id is null then
    new.customer_id := public.user_by_phone(new.customer_phone);
    if public.is_shop_owner(new.shop_id, new.customer_id) then new.customer_id := null; end if;
  end if;
  return new;
end;
$$;

-- ── 2·3. 결제 시작: 사장님 본인 결제 막기, 다른 결제창에 잡아 둔 포인트 빼고 쓰기 ──
create or replace function public.start_payment(p_job uuid, p_points integer)
returns table (order_id text, amount integer, total integer, used_points integer, order_name text)
language plpgsql security definer set search_path = '' as $$
declare
  me uuid := (select auth.uid());
  j public.jobs;
  shop_name text;
  t integer;
  held integer;
  used integer;
  oid text := 'mg' || replace(gen_random_uuid()::text, '-', '');
  nm text;
begin
  if me is null then raise exception '로그인이 필요해요.'; end if;
  -- 같은 손님의 결제 시작은 한 번에 하나씩 (포인트를 두 번 잡지 않게)
  perform pg_advisory_xact_lock(hashtext('matgim.pay:' || me::text));
  select * into j from public.jobs where id = p_job for update;
  if not found or j.customer_id is distinct from me then raise exception '맡긴 일을 찾지 못했어요.'; end if;
  if public.is_shop_owner(j.shop_id, me) then raise exception '내 가게의 일은 결제할 수 없어요.'; end if;
  if exists (select 1 from public.payments where job_id = p_job) then raise exception '이미 결제한 일이에요.'; end if;
  if j.stage <> 3 then raise exception '작업이 끝나면 결제할 수 있어요.'; end if;
  if exists (select 1 from public.job_extras where job_id = p_job and status = 'pending') then
    raise exception '추가 작업에 먼저 답해 주세요.';
  end if;
  t := j.base_price + coalesce((select sum(x.amount) from public.job_extras x where x.job_id = p_job and x.status = 'approved'), 0)::integer;
  if t <= 0 then raise exception '결제할 금액이 없어요. 가게에 문의해 주세요.'; end if;
  -- 30분 안에 연 다른 결제창이 잡아 둔 포인트
  select coalesce(sum(o.used_points), 0)::integer into held from public.payment_orders o
    where o.customer_id = me and o.status = 'ready' and o.job_id <> p_job and o.created_at > now() - interval '30 minutes';
  used := greatest(0, least(coalesce(p_points, 0), public.point_usable(me, t), public.point_balance(me) - held));
  select name into shop_name from public.shops where id = j.shop_id;
  nm := left(shop_name || ' · ' || coalesce(nullif(j.service, ''), '맡긴 일'), 100);
  update public.payment_orders set status = 'cancelled' where job_id = p_job and status = 'ready';
  insert into public.payment_orders (id, job_id, customer_id, total, used_points, amount, order_name)
  values (oid, p_job, me, t, used, t - used, nm);
  return query select oid, t - used, t, used, nm;
end;
$$;

-- ── 2. 결제 승인: 그 사이 포인트가 모자라면 기록하지 않는다 (pay-confirm 이 결제를 자동 취소) ──
create or replace function public.finish_payment(p_order text, p_payment_key text, p_amount integer, p_method text, p_approved_at timestamptz)
returns void language plpgsql security definer set search_path = '' as $$
declare
  o public.payment_orders;
  j public.jobs;
  r numeric;
  f integer;
  at timestamptz := coalesce(p_approved_at, now());
begin
  select * into o from public.payment_orders where id = p_order for update;
  if not found then raise exception 'order not found'; end if;
  if o.status = 'paid' then return; end if;
  if o.amount <> p_amount then raise exception 'amount mismatch'; end if;
  if o.used_points > 0 then
    perform pg_advisory_xact_lock(hashtext('matgim.pay:' || o.customer_id::text));
    if public.point_balance(o.customer_id) < o.used_points then raise exception 'points not enough'; end if;
  end if;
  select * into j from public.jobs where id = o.job_id for update;
  if exists (select 1 from public.payments where job_id = o.job_id) then raise exception 'already paid'; end if;
  r := public.shop_rate(j.shop_id);
  f := round(o.total * r);
  insert into public.payments (job_id, total, rate, fee, payout, paid_at, payout_on, pg_tid, used_points, method)
  values (o.job_id, o.total, r, f, o.total - f, at, public.next_payout_on(at), p_payment_key, o.used_points, p_method);
  update public.jobs set stage = 4, updated_at = now() where id = o.job_id;
  insert into public.job_events (job_id, text) values (o.job_id, '결제 완료 ' || public.won(o.total)
    || case when o.used_points > 0 then ' (포인트 ' || to_char(o.used_points, 'FM999,999') || 'P 포함)' else '' end);
  update public.payment_orders set status = 'paid', payment_key = p_payment_key, method = p_method, paid_at = at where id = p_order;
end;
$$;
revoke all on function public.finish_payment(text, text, integer, text, timestamptz) from public, anon, authenticated;
grant execute on function public.finish_payment(text, text, integer, text, timestamptz) to service_role;

-- ── 4·5. 맡은 일: 사장님 앱(로그인 사용자)이 바꿀 수 있는 것 ─────────
-- 서버 함수(결제·환불·현장 접수)는 함수 주인으로 돌아 이 검사를 받지 않는다.
create function public.jobs_owner_guard() returns trigger
language plpgsql set search_path = '' as $$
begin
  if current_user <> 'authenticated' then return new; end if;
  if tg_op = 'INSERT' then
    if new.stage <> 0 then raise exception '새 일은 접수 전 단계로만 만들 수 있어요.'; end if;
    return new;
  end if;
  if new.stage <> old.stage then
    if old.stage >= 4 then raise exception '결제가 끝난 일은 단계를 바꿀 수 없어요.'; end if;
    if new.stage <> old.stage + 1 then raise exception '단계는 한 칸씩 앞으로만 바꿀 수 있어요.'; end if;
  end if;
  if new.base_price is distinct from old.base_price and old.stage >= 1 then
    raise exception '손님에게 기록을 보낸 뒤에는 금액을 바꿀 수 없어요. 추가 작업으로 손님 동의를 받아 주세요.';
  end if;
  return new;
end;
$$;
create trigger jobs_owner_guard before insert or update on public.jobs
  for each row execute function public.jobs_owner_guard();

-- ── 3·7. 후기: 사장님 본인은 못 쓰고, 전액 환불된 결제에는 못 쓴다 ──
create or replace function public.can_review(j uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.jobs jb join public.payments p on p.job_id = jb.id
    where jb.id = j and jb.customer_id = (select auth.uid()) and p.refunded < p.total
      and not public.is_shop_owner(jb.shop_id, (select auth.uid()))
  );
$$;

create or replace function public.reviews_points() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  p public.payments%rowtype;
begin
  select * into p from public.payments where job_id = new.job_id;
  if not found or p.total <= 0 or p.refunded >= p.total then return new; end if;
  if public.is_shop_owner(new.shop_id, new.customer_id) then return new; end if;
  perform public.point_earn(new.customer_id, 'review', new.job_id::text, 500, '후기 포인트',
    greatest(p.paid_at + interval '7 days', new.created_at));
  return new;
end;
$$;

-- ── 3. 단골·후기 수에서 사장님 본인 번호는 뺀다 ──────────────────
create or replace function public.shop_stats(p_shop uuid) returns table (regulars integer, reviews integer)
language sql stable security definer set search_path = '' as $$
  select
    (select count(distinct j.customer_phone) from public.jobs j join public.shops s on s.id = j.shop_id
      where j.shop_id = p_shop and j.stage >= 1 and j.customer_id is distinct from s.owner_id
        and j.customer_phone is distinct from (select public.kr_phone(u.phone) from auth.users u where u.id = s.owner_id))::integer,
    (select count(*) from public.reviews r join public.shops s on s.id = r.shop_id
      where r.shop_id = p_shop and r.report_status is distinct from 'hidden' and r.customer_id is distinct from s.owner_id)::integer;
$$;

create or replace function public.all_shop_stats() returns table (shop_id uuid, regulars integer, reviews integer)
language sql stable security definer set search_path = '' as $$
  select s.id, st.regulars, st.reviews from public.shops s cross join lateral public.shop_stats(s.id) st;
$$;

-- ── 6. 초대 포인트: 같은 번호로 이미 결제한 적이 있으면 첫 결제가 아니다 ──
-- (탈퇴해도 결제된 일은 거래 기록으로 번호가 남는다: 20261229 delete_account)
create function public.phone_paid_before(p_user uuid, p_except uuid default null) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.jobs j join public.payments p on p.job_id = j.id
    where j.id is distinct from p_except
      and (j.customer_id = p_user
        or j.customer_phone = (select public.kr_phone(u.phone) from auth.users u where u.id = p_user and coalesce(u.phone, '') <> ''))
  );
$$;
revoke all on function public.phone_paid_before(uuid, uuid) from public, anon, authenticated;

create or replace function public.use_invite_code(c text) returns void
language plpgsql security definer set search_path = '' as $$
declare
  me uuid := (select auth.uid());
  who uuid;
  cc text := upper(regexp_replace(coalesce(c, ''), '\s', '', 'g'));
begin
  if me is null then raise exception '로그인이 필요해요.'; end if;
  if exists (select 1 from public.referrals where invitee_id = me) then raise exception '이미 초대 코드를 넣었어요.'; end if;
  if public.phone_paid_before(me) then
    raise exception '초대 코드는 첫 결제 전에만 넣을 수 있어요.';
  end if;
  if (select created_at from auth.users where id = me) < now() - interval '30 days' then
    raise exception '초대 코드는 가입하고 30일 안에만 넣을 수 있어요.';
  end if;
  select user_id into who from public.invite_codes where invite_codes.code = cc;
  if who is null then raise exception '없는 초대 코드예요. 다시 확인해 주세요.'; end if;
  if who = me then raise exception '내 초대 코드는 넣을 수 없어요.'; end if;
  insert into public.referrals (invitee_id, inviter_id, code) values (me, who, cc);
end;
$$;

create or replace function public.payments_points() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  cust uuid;
  r public.referrals%rowtype;
  avail timestamptz := new.paid_at + interval '7 days';
  month_count integer;
begin
  select customer_id into cust from public.jobs where id = new.job_id;
  if cust is null then return new; end if;

  if new.used_points > 0 then
    insert into public.point_ledger (user_id, kind, ref, amount, text, at)
    values (cust, 'use', new.job_id::text, -new.used_points, '결제에 사용', new.paid_at);
  end if;

  select * into r from public.referrals where invitee_id = cust and rewarded_at is null for update;
  if not found or new.total < 10000 then return new; end if;
  -- 첫 결제일 때만: 이 번호로 (탈퇴 전 계정 포함) 결제한 적이 있으면 끝
  if public.phone_paid_before(cust, new.job_id) then return new; end if;

  perform public.point_earn(cust, 'invited', r.inviter_id::text, 1000, '친구 초대 · 첫 결제 축하', avail);
  -- 이번 달 초대 포인트 받은 수: 친구가 탈퇴해도 지워지지 않는 적립 기록으로 센다
  select count(*) into month_count from public.point_ledger
    where user_id = r.inviter_id and kind = 'invite' and amount > 0
      and date_trunc('month', at at time zone 'Asia/Seoul') = date_trunc('month', now() at time zone 'Asia/Seoul');
  if month_count < 10 then
    perform public.point_earn(r.inviter_id, 'invite', cust::text, 1000, '친구 초대 · 친구 첫 결제', avail);
  end if;
  update public.referrals set rewarded_at = now(), inviter_capped = (month_count >= 10), reward_job = new.job_id where invitee_id = cust;
  return new;
end;
$$;

-- ── 8. 맡김이 결정한(또는 손님이 거둔) 환불은 앱에서 다시 요청하지 않는다 ──
create or replace function public.request_refund(p_job uuid, p_reason text, p_detail text, p_amount integer, p_photo text default null) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  me uuid := (select auth.uid());
  j public.jobs;
  p public.payments;
  left_ integer;
  rid uuid;
begin
  if me is null then raise exception '로그인이 필요해요.'; end if;
  select * into j from public.jobs where id = p_job;
  if not found or j.customer_id is distinct from me then raise exception '맡긴 일을 찾지 못했어요.'; end if;
  select * into p from public.payments where job_id = p_job for update;
  if not found then raise exception '결제한 일만 환불을 요청할 수 있어요.'; end if;
  if p.paid_at < now() - interval '3 months' then raise exception '결제한 지 3개월이 지나 앱에서는 요청할 수 없어요. 맡김 고객센터로 연락해 주세요.'; end if;
  if exists (select 1 from public.refunds r where r.job_id = p_job and r.status in ('requested', 'redo', 'declined', 'review', 'approved', 'refunding', 'failed')) then
    raise exception '이미 진행 중인 환불 요청이 있어요.';
  end if;
  if exists (select 1 from public.refunds r where r.job_id = p_job and r.status = 'closed') then
    raise exception '이 일의 환불 요청은 이미 끝났어요. 더 도움이 필요하면 맡김 고객센터로 연락해 주세요.';
  end if;
  left_ := p.total - p.refunded;
  if left_ <= 0 then raise exception '이미 모두 환불된 일이에요.'; end if;
  if coalesce(p_amount, 0) <= 0 or p_amount > left_ then raise exception '환불받을 금액은 1원부터 %까지예요.', public.won(left_); end if;
  if length(coalesce(trim(p_reason), '')) = 0 then raise exception '환불 이유를 골라 주세요.'; end if;
  if trim(p_reason) = '기타' and length(coalesce(trim(p_detail), '')) < 2 then raise exception '어떤 문제인지 짧게 적어 주세요.'; end if;
  if p_photo is not null and (p_photo not like j.shop_id::text || '/' || j.id::text || '/refund-%' or p_photo like '%..%') then
    raise exception '사진을 다시 올려 주세요.';
  end if;

  insert into public.refunds (job_id, customer_id, opened_by, reason, detail, asked, photo)
  values (p_job, me, 'customer', left(trim(p_reason), 40), left(trim(coalesce(p_detail, '')), 500), p_amount, p_photo)
  returning id into rid;
  perform public.refund_note(p_job, '손님 환불 요청 ' || public.won(p_amount) || ' · ' || trim(p_reason));
  perform public.refund_notify(rid, 'owner', 'owner_refund_request',
    '환불 요청 ' || public.won(p_amount) || ' (' || trim(p_reason) || '). 3일 안에 맡김 사장님 앱에서 답해 주세요. '
    || case when p_amount <= 100000 then '답이 없으면 요청대로 환불돼요.' else '답이 없으면 맡김이 살펴봐요.' end);
  return rid;
end;
$$;

-- ── 9. 노쇼 규칙 ────────────────────────────────────────────
-- 시간 바꾸기도 새 예약과 같이: 노쇼 2번 이상(가게가 노쇼 보호를 켰을 때)이거나 바로 확정을 끈 가게면 사장님 확인
create or replace function public.reschedule_booking(p_booking uuid, p_date date, p_time time) returns void
language plpgsql security definer set search_path = '' as $$
declare
  b public.bookings;
  s public.shops;
  noshows int;
begin
  select * into b from public.bookings where id = p_booking for update;
  if not found or b.customer_id is distinct from (select auth.uid()) then raise exception '예약을 찾지 못했어요.'; end if;
  if b.status not in ('requested', 'confirmed', 'proposed') then raise exception '이미 끝난 예약이에요.'; end if;
  if b.date = p_date and b.time = p_time then raise exception '지금 예약과 같은 시간이에요.'; end if;
  if (b.date + b.time) < (now() at time zone 'Asia/Seoul') then
    raise exception '예약 시간이 지나 바꿀 수 없어요. 가게에 연락해 주세요.';
  end if;
  perform pg_advisory_xact_lock(hashtext(b.shop_id::text || p_date::text));
  if not public.booking_fits(b.shop_id, p_date, p_time, b.minutes, b.id) then
    raise exception '방금 그 시간이 마감됐어요. 다른 시간을 골라 주세요.';
  end if;
  if exists (select 1 from public.bookings x where x.id <> b.id and x.shop_id = b.shop_id and x.customer_id = b.customer_id
      and x.date = p_date and x.status in ('requested', 'confirmed', 'proposed')) then
    raise exception '이 가게에 그날 예약이 이미 있어요.';
  end if;
  select * into s from public.shops where id = b.shop_id;
  select count(*) into noshows from public.bookings
    where shop_id = b.shop_id and customer_id = b.customer_id and status = 'noshow';
  perform set_config('matgim.check_in', 'on', true);
  update public.bookings set date = p_date, time = p_time,
    status = case when s.booking_auto and not (s.booking_noshow_guard and noshows >= 2) then 'confirmed' else 'requested' end,
    proposed_date = null, proposed_time = null, from_confirmed = false, reason = null where id = b.id;
  perform set_config('matgim.check_in', 'off', true);
end;
$$;

-- 시간 조건 (앞의 bookings_before_update 다음에 돈다: 이름 순)
create function public.bookings_time_guard() returns trigger
language plpgsql set search_path = '' as $$
declare
  local_now timestamp := now() at time zone 'Asia/Seoul';
begin
  if current_user <> 'authenticated' or current_setting('matgim.check_in', true) = 'on' or new.status = old.status then
    return new;
  end if;
  if new.status = 'noshow' and (old.date + old.time) > local_now then
    raise exception '예약 시간이 지나야 노쇼로 표시할 수 있어요.';
  end if;
  if new.status = 'cancelled' and new.cancelled_by = 'customer' and (old.date + old.time) <= local_now then
    raise exception '예약 시간이 지나 앱에서 취소할 수 없어요. 가게에 연락해 주세요.';
  end if;
  if old.status = 'proposed' and new.status = 'confirmed' and old.proposed_date is not null and new.date = old.proposed_date
     and (old.proposed_date + old.proposed_time) <= local_now then
    raise exception '제안된 시간이 이미 지났어요. 다른 시간으로 바꿔 주세요.';
  end if;
  return new;
end;
$$;
create trigger bookings_time_guard before update on public.bookings
  for each row execute function public.bookings_time_guard();

-- ── 10. 긴 작업은 쉬는 시간을 넘어 이어질 수 있다 (시작 칸만 쉬는 시간 검사) ──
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
    if s.booking_break_from is not null and public.hm(s.booking_break_from) <= mm and mm < public.hm(s.booking_break_to)
       and (k = 0 or need * slot < 240) then return false; end if;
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
        and (b.proposed_date + b.proposed_time) >= local_now
      union all
      select w.start_m, w.end_m from public.walk_in_holds(p_shop, p_date) w
    ) x
    where x.a <= mm and mm < x.z;
    if used >= s.booking_capacity then return false; end if;
  end loop;
  return true;
end;
$$;
