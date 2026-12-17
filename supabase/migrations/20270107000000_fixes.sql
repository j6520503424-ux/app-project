-- 11. 꼭 고칠 것 + 추천 3개 + 가상 해킹 점검 결과 고치기
-- (사장님 앱: 결제 요청 다시 보내기·맡김 밖에서 받음·추가 작업 거두기 / 단골 = 맡김으로 결제한 손님 /
--  후기 포인트는 같은 가게 한 달에 한 번 / 문자 남용 막기 / 예약 규칙 우회 막기 / 사전 신청 덮어쓰기 막기 ...)

-- ── 1. 사장님: 결제 요청 다시 보내기 · 맡김 밖에서 받고 닫기 ──────────
alter table public.jobs add column if not exists closed_offline_at timestamptz;
alter table public.jobs add column if not exists pay_reminds smallint not null default 0;
alter table public.jobs add column if not exists pay_reminded_at timestamptz;

-- 완료 알림을 보냈는데 손님이 결제하지 않을 때: 6시간에 한 번, 모두 3번까지
create function public.remind_payment(p_job uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare
  j public.jobs;
  sh text;
  t integer;
  what text;
begin
  select * into j from public.jobs where id = p_job for update;
  if not found or not public.my_shop(j.shop_id) then raise exception '맡은 일을 찾지 못했어요.'; end if;
  if j.stage <> 3 or j.closed_offline_at is not null or exists (select 1 from public.payments where job_id = p_job) then
    raise exception '결제를 기다리는 일만 다시 보낼 수 있어요.';
  end if;
  if j.pay_reminds >= 3 then raise exception '결제 요청은 3번까지 다시 보낼 수 있어요. 손님에게 직접 연락해 주세요.'; end if;
  if j.pay_reminded_at > now() - interval '6 hours' or j.updated_at > now() - interval '1 hour' then
    raise exception '조금 뒤에 다시 보내 주세요. 결제 요청은 6시간에 한 번 보낼 수 있어요.';
  end if;
  select name into sh from public.shops where id = j.shop_id;
  what := coalesce(nullif(j.item, ''), j.service);
  t := j.base_price + coalesce((select sum(x.amount) from public.job_extras x where x.job_id = p_job and x.status = 'approved'), 0)::integer;
  perform public.enqueue(j.customer_phone, 'pay_remind', '[맡김] ' || sh || ' ' || what || ' 작업이 끝나 결제를 기다리고 있어요. 결제 금액 ' || public.won(t) || '. 맡김 앱에서 결제해 주세요.',
    jsonb_build_object('shop', sh, 'item', what, 'amount', public.won(t), 'job_id', j.id));
  update public.jobs set pay_reminds = pay_reminds + 1, pay_reminded_at = now() where id = p_job;
  insert into public.job_events (job_id, text) values (p_job, '결제 요청을 다시 보냈어요 (' || (j.pay_reminds + 1) || '/3)');
end;
$$;
revoke all on function public.remind_payment(uuid) from public, anon;
grant execute on function public.remind_payment(uuid) to authenticated;

-- 손님이 현금·카드 단말기 등 맡김 밖에서 냈을 때. 수수료 없음 · 단골·후기·포인트에 들어가지 않음.
create function public.close_offline(p_job uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare
  j public.jobs;
begin
  select * into j from public.jobs where id = p_job for update;
  if not found or not public.my_shop(j.shop_id) then raise exception '맡은 일을 찾지 못했어요.'; end if;
  if j.stage <> 3 or j.closed_offline_at is not null then raise exception '완료 알림을 보낸 일만 닫을 수 있어요.'; end if;
  if exists (select 1 from public.payments where job_id = p_job) then raise exception '이미 맡김으로 결제된 일이에요.'; end if;
  -- 손님이 결제창을 연 주문은 막는다 (결제가 끝나도 서버가 받지 않고 바로 취소한다)
  update public.payment_orders set status = 'cancelled' where job_id = p_job and status = 'ready';
  update public.jobs set stage = 4, closed_offline_at = now(), updated_at = now() where id = p_job;
  insert into public.job_events (job_id, text) values (p_job, '가게가 맡김 밖에서 결제받고 닫았어요');
end;
$$;
revoke all on function public.close_offline(uuid) from public, anon;
grant execute on function public.close_offline(uuid) to authenticated;

-- 결제 마무리: 준비된 주문·결제 기다리는 일만 (닫힌 주문·맡김 밖에서 닫은 일은 받지 않는다 → pay-confirm 이 바로 취소)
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
  if o.status <> 'ready' then raise exception 'order not ready'; end if;
  if o.amount <> p_amount then raise exception 'amount mismatch'; end if;
  if o.used_points > 0 then
    perform pg_advisory_xact_lock(hashtext('matgim.pay:' || o.customer_id::text));
    if public.point_balance(o.customer_id) < o.used_points then raise exception 'points not enough'; end if;
  end if;
  select * into j from public.jobs where id = o.job_id for update;
  if j.stage <> 3 or j.closed_offline_at is not null then raise exception 'job not waiting for payment'; end if;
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

-- ── 2. 사장님: 손님이 답하기 전에 추가 작업 요청 거두기 ──────────────
alter table public.job_extras drop constraint if exists job_extras_status_check;
alter table public.job_extras add constraint job_extras_status_check check (status in ('pending', 'approved', 'declined', 'withdrawn'));

create function public.withdraw_extra(p_extra uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare
  e public.job_extras;
  j public.jobs;
begin
  select * into e from public.job_extras where id = p_extra for update;
  if not found then raise exception '추가 작업 요청을 찾지 못했어요.'; end if;
  select * into j from public.jobs where id = e.job_id;
  if not public.my_shop(j.shop_id) then raise exception '추가 작업 요청을 찾지 못했어요.'; end if;
  if e.status <> 'pending' then raise exception '손님이 이미 답한 요청이에요.'; end if;
  update public.job_extras set status = 'withdrawn', decided_at = now() where id = p_extra;
  insert into public.job_events (job_id, text) values (j.id, '추가 작업 요청을 거뒀어요 · ' || e.title);
end;
$$;
revoke all on function public.withdraw_extra(uuid) from public, anon;
grant execute on function public.withdraw_extra(uuid) to authenticated;

-- ── 3. 단골 = 맡김으로 결제한 서로 다른 손님 (사장님 본인·전액 환불 제외) ──
create or replace function public.shop_stats(p_shop uuid) returns table (regulars integer, reviews integer)
language sql stable security definer set search_path = '' as $$
  select
    (select count(distinct j.customer_phone) from public.jobs j
       join public.payments p on p.job_id = j.id
       join public.shops s on s.id = j.shop_id
      where j.shop_id = p_shop and p.refunded < p.total and j.customer_id is distinct from s.owner_id
        and j.customer_phone is distinct from (select public.kr_phone(u.phone) from auth.users u where u.id = s.owner_id))::integer,
    (select count(*) from public.reviews r join public.shops s on s.id = r.shop_id
      where r.shop_id = p_shop and r.report_status is distinct from 'hidden' and r.customer_id is distinct from s.owner_id)::integer;
$$;

-- ── 4. 후기 포인트: 같은 손님은 같은 가게에서 한 달(한국 시간)에 한 번 ──
create or replace function public.reviews_points() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  p public.payments%rowtype;
  mon timestamp := date_trunc('month', now() at time zone 'Asia/Seoul');
begin
  select * into p from public.payments where job_id = new.job_id;
  if not found or p.total <= 0 or p.refunded >= p.total then return new; end if;
  if public.is_shop_owner(new.shop_id, new.customer_id) then return new; end if;
  perform pg_advisory_xact_lock(hashtext('matgim.review:' || new.customer_id::text || new.shop_id::text));
  if exists (
    select 1 from public.point_ledger l join public.jobs jb on jb.id = public.try_uuid(l.ref)
    where l.user_id = new.customer_id and l.kind = 'review' and l.amount > 0 and jb.shop_id = new.shop_id
      and date_trunc('month', l.at at time zone 'Asia/Seoul') = mon
  ) then
    return new;
  end if;
  perform public.point_earn(new.customer_id, 'review', new.job_id::text, 500, '후기 포인트',
    greatest(p.paid_at + interval '7 days', new.created_at));
  return new;
end;
$$;

-- 후기 사진은 쓴 사람 폴더(내 id/...)에 있는 것만 (탈퇴할 때 남의 사진을 지우지 못하게)
create function public.reviews_photo_guard() returns trigger
language plpgsql set search_path = '' as $$
begin
  if exists (select 1 from unnest(new.photo_paths) p where p not like new.customer_id::text || '/%' or p like '%..%') then
    raise exception '후기 사진을 다시 올려 주세요.';
  end if;
  return new;
end;
$$;
create trigger reviews_photo_guard before insert or update of photo_paths on public.reviews
  for each row execute function public.reviews_photo_guard();

-- ── 5. 문자 남용 막기 (가상 해킹 1위) ──────────────────────────────
-- 사장님이 적은 글(가게 이름·맡긴 것·작업·추가 작업 이름)은 손님 문자에 그대로 들어간다: 링크를 넣지 못하게.
create function public.has_link(t text) returns boolean
language sql immutable set search_path = '' as $$
  select coalesce(t, '') ~* '(https?:|www\.|bit\.ly|han\.gl|t\.ly|[a-z0-9-]{2,}\s*\.\s*(com|net|org|kr|co|me|ly|io|app|xyz|site|link|to|gg|shop|store|info|biz|click|top|online|cc|vip|live|kim)([^a-z]|$))';
$$;

create function public.text_guard() returns trigger
language plpgsql set search_path = '' as $$
declare
  today_n integer;
  cap integer;
begin
  if current_user <> 'authenticated' then return new; end if;
  if tg_table_name = 'shops' then
    if public.has_link(new.name) then raise exception '가게 이름에는 주소(링크)를 넣을 수 없어요.'; end if;
  elsif tg_table_name = 'jobs' then
    if public.has_link(new.item) or public.has_link(new.service) then raise exception '맡긴 것·작업 이름에는 주소(링크)를 넣을 수 없어요.'; end if;
    if tg_op = 'INSERT' then
      -- 하루에 만들 수 있는 일: 맡김 결제를 받은 적 있는 가게 200건, 처음 가게 30건
      perform pg_advisory_xact_lock(hashtext('matgim.jobcap:' || new.shop_id::text));
      select count(*) into today_n from public.jobs
        where shop_id = new.shop_id and (created_at at time zone 'Asia/Seoul')::date = (now() at time zone 'Asia/Seoul')::date;
      cap := case when exists (select 1 from public.jobs j join public.payments p on p.job_id = j.id where j.shop_id = new.shop_id) then 200 else 30 end;
      if today_n >= cap then raise exception '오늘 접수할 수 있는 건수(%건)를 넘었어요. 고객센터로 연락해 주세요.', cap; end if;
    end if;
  elsif tg_table_name = 'job_extras' then
    if public.has_link(new.title) or public.has_link(new.reason) or public.has_link(new.alt) then raise exception '추가 작업 내용에는 주소(링크)를 넣을 수 없어요.'; end if;
    if not exists (select 1 from public.jobs j where j.id = new.job_id and j.stage in (1, 2)) then
      raise exception '추가 작업은 맡은 뒤 · 끝나기 전에만 물어볼 수 있어요.';
    end if;
  elsif tg_table_name = 'job_events' then
    -- 손님 동의·결제·환불 기록은 서버만 남긴다 (사장님 앱이 꾸며 넣지 못하게)
    if new.text ~ '^(손님|결제|환불|가게가 (환불|직접 환불|다시 작업|맡김 밖)|맡김)' or public.has_link(new.text) then
      raise exception '이 기록은 서버만 남길 수 있어요.';
    end if;
  end if;
  return new;
end;
$$;
create trigger shops_text_guard before insert or update of name on public.shops for each row execute function public.text_guard();
create trigger jobs_text_guard before insert or update of item, service on public.jobs for each row execute function public.text_guard();
create trigger job_extras_text_guard before insert on public.job_extras for each row execute function public.text_guard();
create trigger job_events_text_guard before insert on public.job_events for each row execute function public.text_guard();

-- 한 번호로 가는 알림은 하루 20건까지 (넘는 것은 쌓지 않는다). 가게 전화번호(사장님 알림)는 300건.
create or replace function public.enqueue(p_phone text, p_kind text, p_text text, p_vars jsonb default '{}'::jsonb, p_after timestamptz default now())
returns void language plpgsql security definer set search_path = '' as $$
declare
  ph text := public.kr_phone(p_phone);
begin
  if ph !~ '^01[0-9]{8,9}$' then return; end if;
  perform pg_advisory_xact_lock(hashtext('matgim.sms:' || ph));
  if (select count(*) from public.notify_queue where to_phone = ph and created_at > now() - interval '24 hours')
     >= (case when exists (select 1 from public.shops s where public.kr_phone(s.phone) = ph and s.closed_at is null) then 300 else 20 end) then
    return;
  end if;
  insert into public.notify_queue (to_phone, kind, text, vars, send_after)
  values (ph, p_kind, p_text, coalesce(p_vars, '{}'::jsonb), coalesce(p_after, now()));
end;
$$;
revoke all on function public.enqueue(text, text, text, jsonb, timestamptz) from public, anon, authenticated;

-- 보낼 알림 가져가기: 가져간 것은 5분 동안 다른 호출이 못 가져간다 (동시에 불려도 두 번 보내지 않게)
create or replace function public.notify_due(p_limit integer default 50)
returns table (id bigint, to_phone text, kind text, text text, vars jsonb)
language plpgsql security definer set search_path = '' as $$
begin
  update public.notify_queue q set sent_at = now(), error = 'skipped: booking changed'
  where q.sent_at is null and q.kind in ('remind_day', 'remind_hour') and q.send_after <= now()
    and not exists (select 1 from public.bookings b where b.id = public.try_uuid(q.vars ->> 'booking_id')
      and b.status = 'confirmed' and b.date = (q.vars ->> 'date')::date and public.hm_kr(b.time) = q.vars ->> 'time');
  update public.notify_queue q set sent_at = now(), error = 'skipped: too late'
  where q.sent_at is null and q.kind in ('remind_day', 'remind_hour') and q.send_after < now() - interval '50 minutes'
    and q.tries = 0;
  return query
    update public.notify_queue q set tries = q.tries + 1, send_after = now() + interval '5 minutes'
    where q.id in (select x.id from public.notify_queue x where x.sent_at is null and x.send_after <= now() and x.tries < 5
                   order by x.send_after limit p_limit for update skip locked)
    returning q.id, q.to_phone, q.kind, q.text, q.vars;
end;
$$;
revoke all on function public.notify_due(integer) from public, anon, authenticated;
grant execute on function public.notify_due(integer) to service_role;

-- 로그인 인증번호 문자: 한 번호에 1시간 5번 · 하루 10번까지 (send-sms 훅이 보내기 전에 묻는다)
create table public.otp_sends (
  id bigint generated always as identity primary key,
  phone text not null,
  at timestamptz not null default now()
);
create index otp_sends_phone_idx on public.otp_sends (phone, at desc);
alter table public.otp_sends enable row level security;
revoke all on public.otp_sends from public, anon, authenticated;

create function public.otp_allow(p_phone text) returns boolean
language plpgsql security definer set search_path = '' as $$
declare
  ph text := public.kr_phone(p_phone);
begin
  perform pg_advisory_xact_lock(hashtext('matgim.otp:' || ph));
  if (select count(*) from public.otp_sends where phone = ph and at > now() - interval '1 hour') >= 5
     or (select count(*) from public.otp_sends where phone = ph and at > now() - interval '24 hours') >= 10
     or (select count(*) from public.otp_sends where at > now() - interval '1 minute') >= 60 then
    return false;
  end if;
  insert into public.otp_sends (phone) values (ph);
  delete from public.otp_sends where at < now() - interval '2 days';
  return true;
end;
$$;
revoke all on function public.otp_allow(text) from public, anon, authenticated;
grant execute on function public.otp_allow(text) to service_role;

-- ── 6. 예약 규칙 우회 막기 (가상 해킹 3위) ───────────────────────────
-- 세션 설정값(matgim.check_in)은 로그인 사용자도 set_config 로 바꿀 수 있다.
-- 대신 '누가 부르는지(current_user)'를 본다: 앱이 직접 바꾸면 authenticated, 서버 함수 안이면 함수 주인.
create or replace function public.bookings_before_update() returns trigger
language plpgsql security invoker set search_path = '' as $$
declare
  me uuid := auth.uid();
  owner boolean := public.my_shop(old.shop_id);
  move text := old.status || '>' || new.status;
begin
  -- 서버(service role)·서버 함수(함수 주인으로 돈다)·로그인 안 한 호출은 그대로 통과.
  -- 예전에는 세션 설정값(matgim.check_in)을 봤는데, 그 값은 로그인 사용자도 바꿀 수 있어 쓰지 않는다.
  if me is null or current_user <> 'authenticated' then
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

create or replace function public.bookings_time_guard() returns trigger
language plpgsql set search_path = '' as $$
declare
  local_now timestamp := now() at time zone 'Asia/Seoul';
begin
  if current_user <> 'authenticated' or new.status = old.status then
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

-- ── 7. 사전 입점 신청: 있는지 알 수 없게, 남의 신청을 덮어쓰지 못하게 (가상 해킹 2위) ──
-- 같은 번호로 다시 내면 처음 신청은 그대로 두고, 새 내용은 메모 끝에 '다시 신청'으로 붙인다 (운영자가 전화로 확인).
-- 답은 늘 'ok'.
create or replace function public.pre_register(p_shop text, p_industry text, p_region text, p_phone text, p_name text, p_memo text, p_source text, p_agree boolean)
returns text language plpgsql security definer set search_path = '' as $$
declare
  ph text := public.kr_phone(p_phone);
begin
  if not coalesce(p_agree, false) then raise exception '개인정보 수집·이용에 동의해 주세요.'; end if;
  if ph !~ '^01[016789][0-9]{7,8}$' then raise exception '휴대폰 번호를 확인해 주세요.'; end if;
  if coalesce(trim(p_shop), '') = '' then raise exception '가게 이름을 적어 주세요.'; end if;
  if coalesce(trim(p_industry), '') = '' or coalesce(trim(p_region), '') = '' then raise exception '업종과 지역을 골라 주세요.'; end if;
  if public.has_link(p_shop) or public.has_link(p_memo) or public.has_link(p_name) then raise exception '주소(링크)는 넣을 수 없어요.'; end if;
  -- 한꺼번에 밀어 넣는 것 막기 (전체 1분 120건)
  if (select count(*) from public.preregistrations where updated_at > now() - interval '1 minute') > 120 then
    raise exception '잠시 뒤에 다시 신청해 주세요.';
  end if;
  insert into public.preregistrations (shop_name, industry, region, phone, owner_name, memo, source)
  values (left(trim(p_shop), 40), left(trim(p_industry), 30), left(trim(p_region), 30), ph,
          nullif(left(trim(coalesce(p_name, '')), 20), ''), nullif(left(trim(coalesce(p_memo, '')), 300), ''), nullif(left(coalesce(p_source, ''), 40), ''))
  on conflict (phone) do update set
    memo = left(coalesce(public.preregistrations.memo || ' / ', '') || '다시 신청: ' || excluded.shop_name || ' · ' || excluded.industry || ' · ' || excluded.region
      || coalesce(' · ' || excluded.memo, ''), 300),
    updated_at = now()
  where public.preregistrations.updated_at < now() - interval '1 minute';
  return 'ok';
end;
$$;
revoke all on function public.pre_register(text, text, text, text, text, text, text, boolean) from public;
grant execute on function public.pre_register(text, text, text, text, text, text, text, boolean) to anon, authenticated;


-- ── 8. 정산 계좌를 맡김이 확인하기 전에는 정산을 멈춰 둔다 (held). 확인 뒤 관리 페이지에서 다시 채워 보낸다 ──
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
    values (s.shop_id, s.payout_on, s.amount, s.cnt, case when acc.account is null or acc.verified_at is null then 'held' else 'ready' end, acc.bank, acc.account, acc.holder)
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

-- 운영자가 계좌를 확인하면 그 가게의 멈춰 둔 정산(held)을 지금 계좌로 채워 다시 보낼 차례(ready)로
create or replace function public.admin_verify_account(p_shop uuid, p_ok boolean) returns void
language plpgsql security definer set search_path = '' as $$
declare
  a public.shop_payout_accounts;
begin
  perform public.admin_guard();
  select * into a from public.shop_payout_accounts where shop_id = p_shop for update;
  if not found then raise exception 'no account'; end if;
  if p_ok and a.bankbook_path is null then raise exception 'no bankbook'; end if;
  update public.shop_payout_accounts set verified_at = case when p_ok then now() end where shop_id = p_shop;
  if p_ok then
    update public.payouts set status = 'ready', bank = a.bank, account = a.account, holder = a.holder
    where shop_id = p_shop and status = 'held';
  end if;
  perform public.admin_note(case when p_ok then 'account_ok' else 'account_unverify' end, p_shop::text,
    jsonb_build_object('bank', a.bank, 'account', a.account, 'holder', a.holder));
end;
$$;
