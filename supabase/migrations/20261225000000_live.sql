-- 실제 운영에 필요한 나머지: 결제대행사(토스페이먼츠)·문자(솔라피) 키만 넣으면 돌게.
--  1. 번호 모양 맞추기, 가게가 번호로 접수한 일을 손님 계정에 붙이기
--  2. 사진 저장소 (맡은 일 사진은 비공개, 후기 사진은 공개)
--  3. 손님이 하는 일: 추가 작업 동의·거절, 예약 시간 바꾸기
--  4. 등급(수수료율)·단골 수를 서버에서 세기
--  5. 결제: 주문 만들기 → 토스 결제창 → 승인되면 서버가 결제·맡은 일 마무리
--  6. 정산: 2주에 한 번(격주 수요일) 가게별로 묶기
--  7. 알림: 보낼 문자를 줄에 쌓고, 서버 함수(notify-send)가 솔라피로 보낸다
--  8. 포인트 1년 지나면 사라지게, 친구 초대 목록

-- ── 1. 번호 ────────────────────────────────────────────────
-- 로그인 번호는 +82 10… (auth.users.phone = '8210…'), 앱은 010… 를 쓴다. 저장은 010… 로 맞춘다.
create function public.kr_phone(p text) returns text
language sql immutable set search_path = '' as $$
  select case when d like '82%' then '0' || substr(d, 3) else d end
  from (select regexp_replace(coalesce(p, ''), '\D', '', 'g') as d) x;
$$;

create function public.user_by_phone(p text) returns uuid
language sql stable security definer set search_path = '' as $$
  select id from auth.users where public.kr_phone(phone) = public.kr_phone(p) and coalesce(phone, '') <> '' limit 1;
$$;
revoke all on function public.user_by_phone(text) from public, anon, authenticated;

-- 예약·맡은 일의 손님 번호를 010… 로. 맡은 일은 그 번호로 가입한 손님이 있으면 바로 붙인다.
-- (이름이 zz_ 로 시작해 다른 before 트리거 뒤에 돈다)
create function public.zz_norm_customer() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  new.customer_phone := public.kr_phone(new.customer_phone);
  if tg_table_name = 'jobs' and new.customer_id is null then
    new.customer_id := public.user_by_phone(new.customer_phone);
  end if;
  return new;
end;
$$;
create trigger bookings_zz_norm before insert or update of customer_phone on public.bookings
  for each row execute function public.zz_norm_customer();
create trigger jobs_zz_norm before insert or update of customer_phone on public.jobs
  for each row execute function public.zz_norm_customer();

-- 가게가 번호로 먼저 접수하고 손님이 나중에 가입한 경우: 로그인할 때 앱이 부른다.
create function public.claim_my_jobs() returns integer
language plpgsql security definer set search_path = '' as $$
declare
  me uuid := (select auth.uid());
  ph text;
  n integer;
begin
  if me is null then return 0; end if;
  select public.kr_phone(phone) into ph from auth.users where id = me;
  if coalesce(ph, '') = '' then return 0; end if;
  update public.jobs set customer_id = me where customer_id is null and customer_phone = ph;
  get diagnostics n = row_count;
  return n;
end;
$$;
revoke all on function public.claim_my_jobs() from public, anon;
grant execute on function public.claim_my_jobs() to authenticated;

-- ── 2. 사진 저장소 ───────────────────────────────────────────
create function public.try_uuid(t text) returns uuid
language plpgsql immutable set search_path = '' as $$
begin
  return t::uuid;
exception when others then
  return null;
end;
$$;

-- 맡은 일 사진: job-photos/<가게 id>/<맡은 일 id>/<파일>. 그 가게 사장님이 올리고, 사장님·그 손님만 본다.
insert into storage.buckets (id, name, public) values ('job-photos', 'job-photos', false) on conflict (id) do nothing;
create policy "맡은 일 사진 올리기" on storage.objects for insert to authenticated
  with check (bucket_id = 'job-photos' and public.my_shop(public.try_uuid((storage.foldername(name))[1])));
create policy "맡은 일 사진 보기" on storage.objects for select to authenticated
  using (bucket_id = 'job-photos' and public.my_job(public.try_uuid((storage.foldername(name))[2])));

-- 후기 사진: review-photos/<손님 id>/<파일>. 누구나 본다.
insert into storage.buckets (id, name, public) values ('review-photos', 'review-photos', true) on conflict (id) do nothing;
create policy "후기 사진 올리기" on storage.objects for insert to authenticated
  with check (bucket_id = 'review-photos' and (storage.foldername(name))[1] = (select auth.uid())::text);

-- ── 3. 손님이 하는 일 ─────────────────────────────────────────
create function public.won(n integer) returns text
language sql immutable set search_path = '' as $$
  select to_char(n, 'FM999,999,999,990') || '원';
$$;

-- 추가 작업 동의·거절: 그 일을 맡긴 손님(휴대폰 인증으로 로그인한 본인)만.
create function public.answer_extra(p_extra uuid, p_ok boolean) returns void
language plpgsql security definer set search_path = '' as $$
declare
  e public.job_extras;
  cust uuid;
begin
  select x.* into e from public.job_extras x where x.id = p_extra for update;
  if not found then raise exception '추가 작업을 찾지 못했어요.'; end if;
  select customer_id into cust from public.jobs where id = e.job_id;
  if cust is distinct from (select auth.uid()) then raise exception '추가 작업을 찾지 못했어요.'; end if;
  if e.status <> 'pending' then raise exception '이미 답한 추가 작업이에요.'; end if;
  update public.job_extras set status = case when p_ok then 'approved' else 'declined' end, decided_at = now() where id = p_extra;
  insert into public.job_events (job_id, text) values (e.job_id,
    case when p_ok then '손님이 동의했어요 (본인 인증) · ' || e.title || ' ' || public.won(e.amount)
         else '손님이 거절했어요 · ' || e.title || ' → ' || coalesce(nullif(e.alt, ''), '하지 않음') end);
  update public.jobs set updated_at = now() where id = e.job_id;
end;
$$;
revoke all on function public.answer_extra(uuid, boolean) from public, anon;
grant execute on function public.answer_extra(uuid, boolean) to authenticated;

-- 손님이 예약 시간을 바꾼다. 맡김 예약은 바로 확정이라 빈 시간이면 바로 확정.
create function public.reschedule_booking(p_booking uuid, p_date date, p_time time) returns void
language plpgsql security definer set search_path = '' as $$
declare
  b public.bookings;
begin
  select * into b from public.bookings where id = p_booking for update;
  if not found or b.customer_id is distinct from (select auth.uid()) then raise exception '예약을 찾지 못했어요.'; end if;
  if b.status not in ('requested', 'confirmed', 'proposed') then raise exception '이미 끝난 예약이에요.'; end if;
  if b.date = p_date and b.time = p_time then raise exception '지금 예약과 같은 시간이에요.'; end if;
  perform pg_advisory_xact_lock(hashtext(b.shop_id::text || p_date::text));
  if not public.booking_fits(b.shop_id, p_date, p_time, b.minutes, b.id) then
    raise exception '방금 그 시간이 마감됐어요. 다른 시간을 골라 주세요.';
  end if;
  if exists (select 1 from public.bookings x where x.id <> b.id and x.shop_id = b.shop_id and x.customer_id = b.customer_id
      and x.date = p_date and x.status in ('requested', 'confirmed', 'proposed')) then
    raise exception '이 가게에 그날 예약이 이미 있어요.';
  end if;
  perform set_config('matgim.check_in', 'on', true);
  update public.bookings set date = p_date, time = p_time, status = 'confirmed', proposed_date = null, proposed_time = null,
    from_confirmed = false, reason = null where id = b.id;
  perform set_config('matgim.check_in', 'off', true);
end;
$$;
revoke all on function public.reschedule_booking(uuid, date, time) from public, anon;
grant execute on function public.reschedule_booking(uuid, date, time) to authenticated;

-- 같은 가게에 같은 날 예약은 하나만 (손님 앱과 같은 규칙)
create function public.bookings_one_per_day() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if exists (select 1 from public.bookings x where x.shop_id = new.shop_id and x.customer_id = new.customer_id
      and x.date = new.date and x.status in ('requested', 'confirmed', 'proposed')) then
    raise exception '이 가게에 같은 날 예약이 이미 있어요. 예약 탭에서 확인해 주세요.';
  end if;
  return new;
end;
$$;
create trigger bookings_one_per_day before insert on public.bookings
  for each row execute function public.bookings_one_per_day();

-- ── 4. 등급 ────────────────────────────────────────────────
-- 앱의 tier.ts 와 같은 식: 단골 = 맡김으로 일을 맡긴(접수 기록을 보낸) 서로 다른 손님 번호, 후기 = 가려지지 않은 후기
create function public.shop_stats(p_shop uuid) returns table (regulars integer, reviews integer)
language sql stable security definer set search_path = '' as $$
  select
    (select count(distinct customer_phone) from public.jobs where shop_id = p_shop and stage >= 1)::integer,
    (select count(*) from public.reviews where shop_id = p_shop and report_status is distinct from 'hidden')::integer;
$$;
revoke all on function public.shop_stats(uuid) from public, anon;
grant execute on function public.shop_stats(uuid) to authenticated;

-- 손님 앱 가게 목록용: 모든 가게의 단골·후기 수 (누구 번호인지는 안 보임)
create function public.all_shop_stats() returns table (shop_id uuid, regulars integer, reviews integer)
language sql stable security definer set search_path = '' as $$
  select s.id,
    (select count(distinct customer_phone) from public.jobs j where j.shop_id = s.id and j.stage >= 1)::integer,
    (select count(*) from public.reviews r where r.shop_id = s.id and r.report_status is distinct from 'hidden')::integer
  from public.shops s;
$$;
revoke all on function public.all_shop_stats() from public, anon;
grant execute on function public.all_shop_stats() to authenticated;

-- 기본 2.5% → 실버 2.0% (단골 10명) → 골드 1.5% (단골 30명 + 후기 20개)
create function public.shop_rate(p_shop uuid) returns numeric
language sql stable security definer set search_path = '' as $$
  select case when s.regulars >= 30 and s.reviews >= 20 then 0.015 when s.regulars >= 10 then 0.02 else 0.025 end
  from public.shop_stats(p_shop) s;
$$;
revoke all on function public.shop_rate(uuid) from public, anon, authenticated;

-- 입금일: 결제한 다음 날부터 따져 가장 가까운 정산 수요일 (2026-01-07부터 14일마다, 서울 날짜). 앱의 payoutDate 와 같다.
create function public.next_payout_on(t timestamptz) returns date
language plpgsql stable set search_path = '' as $$
declare
  d date := (t at time zone 'Asia/Seoul')::date + 1;
begin
  return d + ((((date '2026-01-07' - d) % 14) + 14) % 14);
end;
$$;

-- ── 5. 결제 ────────────────────────────────────────────────
-- 주문: 결제창을 열기 전에 금액을 서버가 정해 둔다. 결제대행사 승인 때 이 금액과 같은지 본다.
create table public.payment_orders (
  id text primary key check (id ~ '^[A-Za-z0-9_-]{6,64}$'),
  job_id uuid not null references public.jobs (id) on delete cascade,
  customer_id uuid not null references auth.users (id) on delete cascade,
  total integer not null check (total > 0),
  used_points integer not null default 0 check (used_points >= 0),
  amount integer not null check (amount > 0),
  order_name text not null,
  status text not null default 'ready' check (status in ('ready', 'paid', 'failed', 'cancelled')),
  payment_key text,
  method text,
  fail_code text,
  fail_message text,
  created_at timestamptz not null default now(),
  paid_at timestamptz,
  check (amount = total - used_points)
);
create index payment_orders_job_idx on public.payment_orders (job_id, created_at desc);
alter table public.payment_orders enable row level security;
grant select on public.payment_orders to authenticated;
create policy "내 주문" on public.payment_orders for select to authenticated using (customer_id = (select auth.uid()));

-- 손님이 결제 버튼을 누르면 (서버 함수 pay-start 가 손님 로그인으로 부른다)
create function public.start_payment(p_job uuid, p_points integer)
returns table (order_id text, amount integer, total integer, used_points integer, order_name text)
language plpgsql security definer set search_path = '' as $$
declare
  me uuid := (select auth.uid());
  j public.jobs;
  shop_name text;
  t integer;
  used integer;
  oid text := 'mg' || replace(gen_random_uuid()::text, '-', '');
  nm text;
begin
  if me is null then raise exception '로그인이 필요해요.'; end if;
  select * into j from public.jobs where id = p_job for update;
  if not found or j.customer_id is distinct from me then raise exception '맡긴 일을 찾지 못했어요.'; end if;
  if exists (select 1 from public.payments where job_id = p_job) then raise exception '이미 결제한 일이에요.'; end if;
  if j.stage <> 3 then raise exception '작업이 끝나면 결제할 수 있어요.'; end if;
  if exists (select 1 from public.job_extras where job_id = p_job and status = 'pending') then
    raise exception '추가 작업에 먼저 답해 주세요.';
  end if;
  t := j.base_price + coalesce((select sum(x.amount) from public.job_extras x where x.job_id = p_job and x.status = 'approved'), 0)::integer;
  if t <= 0 then raise exception '결제할 금액이 없어요. 가게에 문의해 주세요.'; end if;
  used := greatest(0, least(coalesce(p_points, 0), public.point_usable(me, t)));
  select name into shop_name from public.shops where id = j.shop_id;
  nm := left(shop_name || ' · ' || coalesce(nullif(j.service, ''), '맡긴 일'), 100);
  update public.payment_orders set status = 'cancelled' where job_id = p_job and status = 'ready';
  insert into public.payment_orders (id, job_id, customer_id, total, used_points, amount, order_name)
  values (oid, p_job, me, t, used, t - used, nm);
  return query select oid, t - used, t, used, nm;
end;
$$;
revoke all on function public.start_payment(uuid, integer) from public, anon;
grant execute on function public.start_payment(uuid, integer) to authenticated;

-- 결제대행사가 승인하면 (서버 함수 pay-confirm 이 service role 로 부른다). 두 번 불려도 한 번만 된다.
create function public.finish_payment(p_order text, p_payment_key text, p_amount integer, p_method text, p_approved_at timestamptz)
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
  select * into j from public.jobs where id = o.job_id for update;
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

create function public.fail_payment(p_order text, p_code text, p_message text) returns void
language sql security definer set search_path = '' as $$
  update public.payment_orders set status = 'failed', fail_code = left(p_code, 60), fail_message = left(p_message, 200)
  where id = p_order and status = 'ready';
$$;
revoke all on function public.fail_payment(text, text, text) from public, anon, authenticated;

-- ── 6. 정산 (2주에 한 번) ────────────────────────────────────
create table public.payouts (
  id uuid primary key default gen_random_uuid(),
  shop_id uuid not null references public.shops (id) on delete cascade,
  payout_on date not null,
  amount integer not null,
  count integer not null,
  -- ready: 보낼 차례 · requested: 결제대행사에 보냄 · paid: 들어감 · failed: 실패 · held: 정산 계좌가 없어 멈춤
  status text not null default 'ready' check (status in ('ready', 'requested', 'paid', 'failed', 'held')),
  bank text,
  account text,
  holder text,
  pg_payout_id text,
  note text,
  created_at timestamptz not null default now(),
  done_at timestamptz,
  unique (shop_id, payout_on)
);
alter table public.payments add column payout_id uuid references public.payouts (id);
create index payments_unpaid_idx on public.payments (payout_on) where payout_id is null;
alter table public.payouts enable row level security;
grant select on public.payouts to authenticated;
create policy "내 가게 정산" on public.payouts for select to authenticated using (public.my_shop(shop_id));

-- 입금일이 된 결제를 가게별로 한 줄로 묶는다. 매일 돌려도 된다 (이미 묶은 건 건너뜀).
create function public.build_payouts(p_day date default null) returns integer
language plpgsql security definer set search_path = '' as $$
declare
  d date := coalesce(p_day, (now() at time zone 'Asia/Seoul')::date);
  s record;
  pid uuid;
  acc public.shop_payout_accounts;
  n integer := 0;
begin
  for s in
    select p.shop_id, p.payout_on, sum(p.payout)::integer as amount, count(*)::integer as cnt
    from (select pm.*, jb.shop_id from public.payments pm join public.jobs jb on jb.id = pm.job_id) p
    where p.payout_id is null and p.payout_on <= d
    group by p.shop_id, p.payout_on
  loop
    select * into acc from public.shop_payout_accounts where shop_id = s.shop_id;
    insert into public.payouts (shop_id, payout_on, amount, count, status, bank, account, holder)
    values (s.shop_id, s.payout_on, s.amount, s.cnt, case when acc.account is null then 'held' else 'ready' end, acc.bank, acc.account, acc.holder)
    on conflict (shop_id, payout_on) do update set amount = public.payouts.amount + excluded.amount, count = public.payouts.count + excluded.count
    returning id into pid;
    update public.payments pm set payout_id = pid
    from public.jobs jb where jb.id = pm.job_id and jb.shop_id = s.shop_id and pm.payout_on = s.payout_on and pm.payout_id is null;
    n := n + 1;
  end loop;
  return n;
end;
$$;
revoke all on function public.build_payouts(date) from public, anon, authenticated;

-- 운영자가 결제대행사 지급대행(상점관리자 엑셀 업로드)으로 보낼 때 쓰는 목록
create view public.payout_sheet with (security_invoker = true) as
  select p.id, p.payout_on, s.name as shop_name, s.biz_no, p.bank, p.account, p.holder, p.amount, p.count, p.status
  from public.payouts p join public.shops s on s.id = p.shop_id
  order by p.payout_on, s.name;
revoke all on public.payout_sheet from public, anon, authenticated;

-- ── 7. 알림 ────────────────────────────────────────────────
-- 보낼 문자를 쌓는다. 서버 함수 notify-send 가 솔라피(알림톡, 안 되면 문자)로 보낸다.
create table public.notify_queue (
  id bigint generated always as identity primary key,
  to_phone text not null,
  kind text not null,
  text text not null,
  vars jsonb not null default '{}'::jsonb,
  send_after timestamptz not null default now(),
  created_at timestamptz not null default now(),
  sent_at timestamptz,
  tries smallint not null default 0,
  error text
);
create index notify_queue_due_idx on public.notify_queue (send_after) where sent_at is null;
alter table public.notify_queue enable row level security;
-- 앱은 읽지도 쓰지도 않는다 (service role 만)

create function public.enqueue(p_phone text, p_kind text, p_text text, p_vars jsonb default '{}'::jsonb, p_after timestamptz default now())
returns void language sql security definer set search_path = '' as $$
  insert into public.notify_queue (to_phone, kind, text, vars, send_after)
  select public.kr_phone(p_phone), p_kind, p_text, coalesce(p_vars, '{}'::jsonb), coalesce(p_after, now())
  where public.kr_phone(p_phone) ~ '^01[0-9]{8,9}$';
$$;
revoke all on function public.enqueue(text, text, text, jsonb, timestamptz) from public, anon, authenticated;

create function public.md_kr(d date) returns text language sql immutable set search_path = '' as $$
  select extract(month from d)::int || '월 ' || extract(day from d)::int || '일';
$$;
create function public.hm_kr(t time) returns text language sql immutable set search_path = '' as $$
  select to_char(t, 'HH24:MI');
$$;

-- 맡은 일 단계가 바뀌면 손님에게
create function public.notify_job() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  sh text;
  t integer;
  what text := coalesce(nullif(new.item, ''), new.service);
begin
  if new.stage = old.stage or new.stage not in (1, 2, 3) then return new; end if;
  select name into sh from public.shops where id = new.shop_id;
  if new.stage = 1 then
    perform public.enqueue(new.customer_phone, 'job_received', '[맡김] ' || sh || '에서 맡긴 ' || what || '의 사진과 기록을 보냈어요. 맡김 앱에서 확인해 주세요.',
      jsonb_build_object('shop', sh, 'item', what, 'job_id', new.id));
  elsif new.stage = 2 then
    perform public.enqueue(new.customer_phone, 'job_started', '[맡김] ' || sh || '에서 ' || what || ' 작업을 시작했어요.',
      jsonb_build_object('shop', sh, 'item', what, 'job_id', new.id));
  else
    t := new.base_price + coalesce((select sum(x.amount) from public.job_extras x where x.job_id = new.id and x.status = 'approved'), 0)::integer;
    perform public.enqueue(new.customer_phone, 'job_done', '[맡김] ' || sh || ' ' || what || ' 작업이 끝났어요. 결제 금액 ' || public.won(t) || '. 맡김 앱에서 완료 사진을 보고 결제해 주세요.',
      jsonb_build_object('shop', sh, 'item', what, 'amount', public.won(t), 'job_id', new.id));
  end if;
  return new;
end;
$$;
create trigger notify_job after update of stage on public.jobs for each row execute function public.notify_job();

-- 추가 작업 요청이 오면 손님에게
create function public.notify_extra() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  j public.jobs;
  sh text;
begin
  select * into j from public.jobs where id = new.job_id;
  select name into sh from public.shops where id = j.shop_id;
  perform public.enqueue(j.customer_phone, 'extra_request', '[맡김] ' || sh || '에서 추가 작업 동의를 요청했어요: ' || new.title || ' ' || public.won(new.amount)
    || '. 맡김 앱에서 사진을 보고 동의하거나 거절해 주세요.',
    jsonb_build_object('shop', sh, 'title', new.title, 'amount', public.won(new.amount), 'job_id', j.id));
  return new;
end;
$$;
create trigger notify_extra after insert on public.job_extras for each row execute function public.notify_extra();

-- 예약: 확정되면 손님에게 + 사장님에게, 전날 저녁·1시간 전 알림 예약. 바뀌거나 취소되면 상대에게.
create function public.notify_booking() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  s public.shops;
  at_txt text := public.md_kr(new.date) || ' ' || public.hm_kr(new.time);
  starts timestamptz := (new.date + new.time) at time zone 'Asia/Seoul';
  v jsonb;
begin
  select * into s from public.shops where id = new.shop_id;
  v := jsonb_build_object('shop', s.name, 'service', new.service, 'when', at_txt, 'booking_id', new.id, 'date', new.date, 'time', public.hm_kr(new.time));
  if tg_op = 'INSERT' or new.status is distinct from old.status or new.date is distinct from old.date or new.time is distinct from old.time then
    if new.status = 'confirmed' then
      perform public.enqueue(new.customer_phone, 'booking_confirmed', '[맡김] ' || s.name || ' ' || at_txt || ' ' || new.service || ' 예약이 확정됐어요.', v);
      perform public.enqueue(s.phone, 'owner_booking', '[맡김 사장님] ' || case when tg_op = 'INSERT' then '새 예약' else '예약 변경' end || ' · ' || at_txt || ' ' || new.service, v);
      if s.booking_remind_day_before then
        perform public.enqueue(new.customer_phone, 'remind_day', '[맡김] 내일 ' || public.hm_kr(new.time) || ' ' || s.name || ' ' || new.service || ' 예약이 있어요.', v,
          ((new.date - 1) + time '19:00') at time zone 'Asia/Seoul');
      end if;
      if s.booking_remind_hour_before then
        perform public.enqueue(new.customer_phone, 'remind_hour', '[맡김] 1시간 뒤 ' || public.hm_kr(new.time) || ' ' || s.name || ' ' || new.service || ' 예약이에요.', v,
          starts - interval '1 hour');
      end if;
    elsif new.status = 'proposed' then
      perform public.enqueue(new.customer_phone, 'booking_proposed', '[맡김] ' || s.name || '에서 예약 시간을 ' || public.md_kr(new.proposed_date) || ' ' || public.hm_kr(new.proposed_time)
        || '로 바꾸자고 했어요. 맡김 앱에서 답해 주세요.', v);
    elsif new.status = 'cancelled' and new.cancelled_by = 'owner' then
      perform public.enqueue(new.customer_phone, 'booking_cancelled', '[맡김] ' || s.name || ' ' || at_txt || ' 예약이 취소됐어요. 이유: ' || coalesce(new.reason, '가게 사정'), v);
    elsif new.status = 'cancelled' and new.cancelled_by = 'customer' then
      perform public.enqueue(s.phone, 'owner_cancelled', '[맡김 사장님] 손님이 ' || at_txt || ' ' || new.service || ' 예약을 취소했어요.', v);
    end if;
  end if;
  return new;
end;
$$;
create trigger notify_booking after insert or update on public.bookings for each row execute function public.notify_booking();

-- 결제가 끝나면 사장님에게
create function public.notify_payment() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  s public.shops;
  j public.jobs;
begin
  select * into j from public.jobs where id = new.job_id;
  select * into s from public.shops where id = j.shop_id;
  perform public.enqueue(s.phone, 'owner_paid', '[맡김 사장님] ' || coalesce(nullif(j.item, ''), j.service) || ' 결제 완료 ' || public.won(new.total)
    || ' · ' || public.md_kr(new.payout_on) || ' 입금 예정 ' || public.won(new.payout),
    jsonb_build_object('item', coalesce(nullif(j.item, ''), j.service), 'amount', public.won(new.total), 'payout', public.won(new.payout), 'payout_on', public.md_kr(new.payout_on)));
  return new;
end;
$$;
create trigger notify_payment after insert on public.payments for each row execute function public.notify_payment();

-- notify-send 가 가져갈 줄 (예약 알림은 예약이 그대로일 때만)
create function public.notify_due(p_limit integer default 50)
returns table (id bigint, to_phone text, kind text, text text, vars jsonb)
language plpgsql security definer set search_path = '' as $$
begin
  -- 시간·상태가 바뀐 예약의 미리 알림은 버린다
  update public.notify_queue q set sent_at = now(), error = 'skipped: booking changed'
  where q.sent_at is null and q.kind in ('remind_day', 'remind_hour') and q.send_after <= now()
    and not exists (select 1 from public.bookings b where b.id = public.try_uuid(q.vars ->> 'booking_id')
      and b.status = 'confirmed' and b.date = (q.vars ->> 'date')::date and public.hm_kr(b.time) = q.vars ->> 'time');
  -- 너무 늦은 미리 알림도 버린다 (예약 시간이 지남)
  update public.notify_queue q set sent_at = now(), error = 'skipped: too late'
  where q.sent_at is null and q.kind in ('remind_day', 'remind_hour') and q.send_after < now() - interval '50 minutes';
  return query
    update public.notify_queue q set tries = q.tries + 1
    where q.id in (select x.id from public.notify_queue x where x.sent_at is null and x.send_after <= now() and x.tries < 5
                   order by x.send_after limit p_limit for update skip locked)
    returning q.id, q.to_phone, q.kind, q.text, q.vars;
end;
$$;
revoke all on function public.notify_due(integer) from public, anon, authenticated;

-- ── 8. 포인트 ───────────────────────────────────────────────
-- 1년이 지난 포인트를 사라지게 한다. 쓴 포인트는 먼저 사라질 것부터 쓴 것으로 센다 (앱의 pointState 와 같은 계산).
create function public.expire_points() returns integer
language plpgsql security definer set search_path = '' as $$
declare
  u record;
  lot record;
  spent integer;
  gone integer;
  done integer;
  n integer := 0;
begin
  for u in select distinct user_id from public.point_ledger where amount > 0 and expires_at < now() loop
    select coalesce(-sum(amount), 0) into spent from public.point_ledger where user_id = u.user_id and kind in ('use', 'revoke', 'admin') and amount < 0;
    select coalesce(-sum(amount), 0) into done from public.point_ledger where user_id = u.user_id and kind = 'expire';
    gone := 0;
    for lot in select amount, expires_at from public.point_ledger where user_id = u.user_id and amount > 0 order by expires_at, id loop
      if spent >= lot.amount then
        spent := spent - lot.amount;
      else
        if lot.expires_at < now() then gone := gone + (lot.amount - spent); end if;
        spent := 0;
      end if;
    end loop;
    if gone > done then
      insert into public.point_ledger (user_id, kind, ref, amount, text) values (u.user_id, 'expire', '', -(gone - done), '기간이 지나 사라짐');
      n := n + 1;
    end if;
  end loop;
  return n;
end;
$$;
revoke all on function public.expire_points() from public, anon, authenticated;

-- 내가 초대한 친구 (번호는 가운데를 가린다)
create function public.my_invites() returns table (phone text, joined_at timestamptz, paid_at timestamptz, capped boolean)
language sql stable security definer set search_path = '' as $$
  select
    case when length(public.kr_phone(u.phone)) >= 10 then left(public.kr_phone(u.phone), 3) || '-****-' || right(public.kr_phone(u.phone), 4) else '010-****-****' end,
    r.created_at, r.rewarded_at, r.inviter_capped
  from public.referrals r join auth.users u on u.id = r.invitee_id
  where r.inviter_id = (select auth.uid())
  order by r.created_at desc;
$$;
revoke all on function public.my_invites() from public, anon;
grant execute on function public.my_invites() to authenticated;

-- 서버 함수(service role)만 쓰는 것들: 명시적으로 열어 둔다
grant execute on function public.finish_payment(text, text, integer, text, timestamptz) to service_role;
grant execute on function public.fail_payment(text, text, text) to service_role;
grant execute on function public.build_payouts(date) to service_role;
grant execute on function public.notify_due(integer) to service_role;
grant execute on function public.expire_points() to service_role;
grant select, update on public.notify_queue to service_role;
grant select, update on public.payment_orders to service_role;
grant select, update on public.payouts to service_role;
grant select on public.payout_sheet to service_role;

-- ── 매일·자주 도는 일 (pg_cron 을 켜면 자동) ─────────────────────
do $$
begin
  if exists (select 1 from pg_extension where extname = 'pg_cron') then
    perform cron.schedule('expire-points', '10 0 * * *', 'select public.expire_points()');
    perform cron.schedule('build-payouts', '0 6 * * *', 'select public.build_payouts()');
  end if;
end;
$$;
