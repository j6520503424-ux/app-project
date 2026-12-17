-- 환불 (취소·환불 규정 site/refund.html 과 같은 규칙)
--
--  흐름
--   손님 요청(requested) ─ 가게 답: 환불(approved) · 다시 작업(redo) · 거절(declined)
--   다시 작업·거절이면 손님이 받아들이거나(closed) 맡김 조정을 요청(review)
--   가게가 3일 안에 답하지 않으면 자동으로 맡김 조정(review)
--   맡김 조정은 운영자가 SQL 편집기에서 decide_refund 로 정한다
--   가게가 먼저 직접 환불할 수도 있다(owner_refund → approved)
--   approved 는 서버 함수 refund-run 이 토스페이먼츠 결제 취소 → finish_refund(refunded) 또는 fail_refund(failed)
--
--  돈 계산 (금액은 모두 '그 일의 합계' 기준)
--   · 돌려줄 금액 중 카드 등으로 낸 돈부터 돌려주고, 모자란 만큼 포인트로 돌려준다
--   · 수수료는 남은 금액 기준으로 다시 계산한다 (환불한 만큼 수수료도 받지 않음)
--   · 가게 정산에서 뺄 금액 = 환불 금액 − 돌려준 수수료
--     정산 전이면 그 결제와 같은 정산일에서, 이미 정산에 묶였으면 다음 정산일에서 뺀다
--     빼고 나서 0원 이하이면 그 가게 정산은 다음으로 넘긴다
--  포인트
--   · 결제에 쓴 포인트를 돌려줄 때: 바로 쓸 수 있고 1년 뒤 사라진다
--   · 다 환불되면 그 일의 후기 포인트를, 남은 금액이 1만 원 아래가 되면 그 결제로 준 친구 초대 포인트를 거둔다
--     아직 들어오지 않은(7일 전) 포인트는 지우고, 이미 들어온 것은 회수 줄을 넣는다 (써 버렸으면 앞으로 쌓일 포인트에서 빠짐)

-- ── 표 ─────────────────────────────────────────────────────
alter table public.payments
  add column refunded integer not null default 0,
  add column cash_refunded integer not null default 0,
  add constraint payments_refund_le_total check (refunded >= 0 and refunded <= total),
  add constraint payments_cash_refund_le_paid check (cash_refunded >= 0 and cash_refunded <= total - used_points);

create table public.refunds (
  id uuid primary key default gen_random_uuid(),
  job_id uuid not null references public.jobs (id) on delete cascade,
  customer_id uuid references auth.users (id) on delete set null,
  -- customer 손님 요청 · owner 가게가 직접 · admin 맡김 운영
  opened_by text not null check (opened_by in ('customer', 'owner', 'admin')),
  reason text not null check (length(reason) between 1 and 40),
  detail text not null default '' check (length(detail) <= 500),
  -- 손님이 찍은 사진: job-photos/<가게>/<일>/refund-… (가게·손님만 봄)
  photo text check (length(photo) <= 300),
  -- 손님이 원한 금액 · 정해진 금액
  asked integer not null check (asked > 0),
  amount integer check (amount > 0),
  -- 가게·맡김의 답
  answer text check (length(answer) <= 300),
  status text not null default 'requested'
    check (status in ('requested', 'redo', 'declined', 'review', 'approved', 'refunding', 'refunded', 'failed', 'closed')),
  requested_at timestamptz not null default now(),
  answered_at timestamptz,
  -- 결제 취소 결과
  cash integer check (cash >= 0),
  points integer check (points >= 0),
  fee_back integer,
  payout_back integer,
  payout_on date,
  payout_id uuid references public.payouts (id),
  pg_cancel_key text,
  refunded_at timestamptz,
  claimed_at timestamptz,
  tries smallint not null default 0,
  error text
);
-- 한 일에 진행 중인 환불은 하나만
create unique index refunds_open_once on public.refunds (job_id)
  where status in ('requested', 'redo', 'declined', 'review', 'approved', 'refunding', 'failed');
create index refunds_job_idx on public.refunds (job_id, requested_at desc);
create index refunds_unpaid_idx on public.refunds (payout_on) where status = 'refunded' and payout_id is null;
alter table public.refunds enable row level security;
grant select on public.refunds to authenticated;
create policy "환불 보기" on public.refunds for select to authenticated using (public.my_job(job_id));

-- 포인트: 돌려준 포인트(refund) 종류, 같은 회수를 두 번 하지 않게
alter table public.point_ledger drop constraint point_ledger_kind_check;
alter table public.point_ledger add constraint point_ledger_kind_check
  check (kind in ('review', 'invite', 'invited', 'signup', 'use', 'expire', 'revoke', 'admin', 'refund'));
create unique index point_ledger_revoke_once on public.point_ledger (user_id, ref) where kind in ('revoke', 'refund');

-- 친구 초대 포인트를 준 결제 (환불하면 거두려고)
alter table public.referrals add column reward_job uuid references public.jobs (id) on delete set null;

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
  if exists (select 1 from public.jobs j join public.payments p on p.job_id = j.id where j.customer_id = cust and p.job_id <> new.job_id) then
    return new;
  end if;

  perform public.point_earn(cust, 'invited', r.inviter_id::text, 1000, '친구 초대 · 첫 결제 축하', avail);
  select count(*) into month_count from public.referrals
    where inviter_id = r.inviter_id and rewarded_at is not null and not inviter_capped
      and date_trunc('month', rewarded_at at time zone 'Asia/Seoul') = date_trunc('month', now() at time zone 'Asia/Seoul');
  if month_count < 10 then
    perform public.point_earn(r.inviter_id, 'invite', cust::text, 1000, '친구 초대 · 친구 첫 결제', avail);
  end if;
  update public.referrals set rewarded_at = now(), inviter_capped = (month_count >= 10), reward_job = new.job_id where invitee_id = cust;
  return new;
end;
$$;

-- 준 포인트 거두기 (u 의 kind·ref 적립 줄)
create function public.point_take_back(u uuid, k text, r text, why text) returns void
language plpgsql security definer set search_path = '' as $$
declare
  lot public.point_ledger;
begin
  select * into lot from public.point_ledger where user_id = u and kind = k and ref = r and amount > 0;
  if not found then return; end if;
  if lot.available_at > now() then
    -- 아직 들어오지 않은 포인트: 없던 일로
    delete from public.point_ledger where id = lot.id;
  else
    insert into public.point_ledger (user_id, kind, ref, amount, text)
    values (u, 'revoke', k || ':' || r, -lot.amount, why)
    on conflict do nothing;
  end if;
end;
$$;
revoke all on function public.point_take_back(uuid, text, text, text) from public, anon, authenticated;

-- ── 도움 함수 ────────────────────────────────────────────────
-- 아직 돌려줄 수 있는 금액
create function public.refundable(p_job uuid) returns integer
language sql stable security definer set search_path = '' as $$
  select coalesce((select total - refunded from public.payments where job_id = p_job), 0);
$$;
revoke all on function public.refundable(uuid) from public, anon, authenticated;

create function public.refund_note(p_job uuid, p_text text) returns void
language sql security definer set search_path = '' as $$
  insert into public.job_events (job_id, text) values (p_job, left(p_text, 200));
$$;
revoke all on function public.refund_note(uuid, text) from public, anon, authenticated;

-- 알림 (손님 · 사장님)
create function public.refund_notify(p_refund uuid, p_to text, p_kind text, p_text text) returns void
language plpgsql security definer set search_path = '' as $$
declare
  j public.jobs;
  sh text;
  what text;
begin
  select jb.* into j from public.jobs jb join public.refunds r on r.job_id = jb.id where r.id = p_refund;
  select name into sh from public.shops where id = j.shop_id;
  what := coalesce(nullif(j.item, ''), j.service);
  perform public.enqueue(
    case when p_to = 'owner' then public.owner_phone(j.shop_id) else j.customer_phone end,
    p_kind,
    case when p_to = 'owner' then '[맡김 사장님] ' || what || ': ' else '[맡김] ' || sh || '에 맡긴 ' || what || ': ' end || p_text,
    jsonb_build_object('shop', sh, 'item', what, 'job_id', j.id, 'refund_id', p_refund));
end;
$$;
revoke all on function public.refund_notify(uuid, text, text, text) from public, anon, authenticated;

-- ── 손님 ────────────────────────────────────────────────────
-- 환불 요청: 결제한 지 3개월 안, 진행 중인 환불이 없을 때
create function public.request_refund(p_job uuid, p_reason text, p_detail text, p_amount integer, p_photo text default null) returns uuid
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
revoke all on function public.request_refund(uuid, text, text, integer, text) from public, anon;
grant execute on function public.request_refund(uuid, text, text, integer, text) to authenticated;

-- 환불 사진 올리기: 그 일을 맡긴 손님만, job-photos/<가게>/<일>/refund-… (보기는 기존 '맡은 일 사진 보기' 규칙)
create policy "환불 사진 올리기" on storage.objects for insert to authenticated
  with check (
    bucket_id = 'job-photos'
    and (storage.filename(name)) like 'refund-%'
    and exists (
      select 1 from public.jobs jb
      where jb.id = public.try_uuid((storage.foldername(name))[2])
        and jb.shop_id = public.try_uuid((storage.foldername(name))[1])
        and jb.customer_id = (select auth.uid())
    )
  );

-- 가게 답(다시 작업·거절)에: 받아들임(accept) · 맡김 조정 요청(escalate) · 요청 거두기(withdraw, 가게가 답하기 전)
create function public.reply_refund(p_refund uuid, p_action text) returns void
language plpgsql security definer set search_path = '' as $$
declare
  me uuid := (select auth.uid());
  r public.refunds;
begin
  select * into r from public.refunds where id = p_refund for update;
  if not found or r.customer_id is distinct from me then raise exception '환불 요청을 찾지 못했어요.'; end if;
  if p_action = 'withdraw' then
    if r.status <> 'requested' then raise exception '가게가 이미 답했어요.'; end if;
    update public.refunds set status = 'closed', answered_at = now(), answer = '손님이 요청을 거뒀어요' where id = r.id;
    perform public.refund_note(r.job_id, '손님이 환불 요청을 거뒀어요');
    perform public.refund_notify(r.id, 'owner', 'owner_refund_closed', '손님이 환불 요청을 거뒀어요.');
  elsif p_action = 'accept' then
    if r.status not in ('redo', 'declined') then raise exception '지금은 답할 수 없어요.'; end if;
    update public.refunds set status = 'closed' where id = r.id;
    perform public.refund_note(r.job_id, case when r.status = 'redo' then '손님이 다시 작업을 받아들였어요' else '손님이 가게 답을 받아들였어요' end);
    perform public.refund_notify(r.id, 'owner', 'owner_refund_closed',
      case when r.status = 'redo' then '손님이 다시 작업을 받아들였어요. 손님과 시간을 맞춰 주세요.' else '손님이 환불 거절을 받아들였어요.' end);
  elsif p_action = 'escalate' then
    if r.status not in ('redo', 'declined') then raise exception '지금은 조정을 요청할 수 없어요.'; end if;
    update public.refunds set status = 'review' where id = r.id;
    perform public.refund_note(r.job_id, '손님이 맡김 조정을 요청했어요');
    perform public.refund_notify(r.id, 'owner', 'owner_refund_review', '환불 건을 맡김이 살펴봐요. 사진과 기록을 확인한 뒤 연락드릴게요.');
  else
    raise exception '알 수 없는 답이에요.';
  end if;
end;
$$;
revoke all on function public.reply_refund(uuid, text) from public, anon;
grant execute on function public.reply_refund(uuid, text) to authenticated;

-- ── 사장님 ──────────────────────────────────────────────────
-- 손님 요청에 답: refund(금액) · redo(다시 작업, 안내) · decline(이유)
create function public.answer_refund(p_refund uuid, p_action text, p_amount integer, p_note text) returns void
language plpgsql security definer set search_path = '' as $$
declare
  r public.refunds;
  sid uuid;
  left_ integer;
  note text := left(trim(coalesce(p_note, '')), 300);
begin
  select * into r from public.refunds where id = p_refund for update;
  if not found then raise exception '환불 요청을 찾지 못했어요.'; end if;
  select shop_id into sid from public.jobs where id = r.job_id;
  if not public.my_shop(sid) then raise exception '환불 요청을 찾지 못했어요.'; end if;
  if r.status <> 'requested' then raise exception '이미 답한 환불 요청이에요.'; end if;

  if p_action = 'refund' then
    left_ := public.refundable(r.job_id);
    if coalesce(p_amount, 0) <= 0 or p_amount > left_ then raise exception '환불 금액은 1원부터 %까지예요.', public.won(left_); end if;
    update public.refunds set status = 'approved', amount = p_amount, answer = nullif(note, ''), answered_at = now() where id = r.id;
    perform public.refund_note(r.job_id, '가게가 환불하기로 했어요 · ' || public.won(p_amount));
    perform public.refund_notify(r.id, 'customer', 'refund_approved',
      '환불 ' || public.won(p_amount) || '을 진행해요. 결제 취소가 끝나면 다시 알려 드릴게요.');
  elsif p_action in ('redo', 'decline') then
    if length(note) < 5 then raise exception '손님에게 보낼 안내를 5자 이상 적어 주세요.'; end if;
    update public.refunds set status = case when p_action = 'redo' then 'redo' else 'declined' end, answer = note, answered_at = now() where id = r.id;
    perform public.refund_note(r.job_id, case when p_action = 'redo' then '가게가 다시 작업을 제안했어요' else '가게가 환불을 거절했어요' end);
    perform public.refund_notify(r.id, 'customer', 'refund_answered',
      case when p_action = 'redo' then '가게가 환불 대신 다시 작업을 제안했어요' else '가게가 환불 요청에 답했어요' end
      || '. 맡김 앱에서 확인하고, 동의하지 않으면 맡김 조정을 요청해 주세요.');
  else
    raise exception '알 수 없는 답이에요.';
  end if;
end;
$$;
revoke all on function public.answer_refund(uuid, text, integer, text) from public, anon;
grant execute on function public.answer_refund(uuid, text, integer, text) to authenticated;

-- 가게가 먼저 직접 환불 (잘못 받은 금액 등)
create function public.owner_refund(p_job uuid, p_amount integer, p_reason text) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  j public.jobs;
  left_ integer;
  rid uuid;
begin
  select * into j from public.jobs where id = p_job;
  if not found or not public.my_shop(j.shop_id) then raise exception '맡은 일을 찾지 못했어요.'; end if;
  if not exists (select 1 from public.payments where job_id = p_job) then raise exception '결제한 일만 환불할 수 있어요.'; end if;
  if exists (select 1 from public.refunds r where r.job_id = p_job and r.status in ('requested', 'redo', 'declined', 'review', 'approved', 'refunding', 'failed')) then
    raise exception '진행 중인 환불이 있어요. 그 건부터 처리해 주세요.';
  end if;
  left_ := public.refundable(p_job);
  if coalesce(p_amount, 0) <= 0 or p_amount > left_ then raise exception '환불 금액은 1원부터 %까지예요.', public.won(left_); end if;
  if length(coalesce(trim(p_reason), '')) < 2 then raise exception '환불 이유를 적어 주세요.'; end if;
  insert into public.refunds (job_id, customer_id, opened_by, reason, asked, amount, status, answered_at)
  values (p_job, j.customer_id, 'owner', left(trim(p_reason), 40), p_amount, p_amount, 'approved', now())
  returning id into rid;
  perform public.refund_note(p_job, '가게가 직접 환불 ' || public.won(p_amount) || ' · ' || trim(p_reason));
  perform public.refund_notify(rid, 'customer', 'refund_approved',
    '가게가 ' || public.won(p_amount) || '을 환불해요 (' || trim(p_reason) || '). 결제 취소가 끝나면 다시 알려 드릴게요.');
  return rid;
end;
$$;
revoke all on function public.owner_refund(uuid, integer, text) from public, anon;
grant execute on function public.owner_refund(uuid, integer, text) to authenticated;

-- ── 맡김 운영 (SQL 편집기 · service role) ─────────────────────
-- 맡김 조정 결과: p_amount 0 이면 환불 없이 끝, 아니면 그 금액 환불. 결제 취소가 실패한 건(failed)을 다시 시도할 때도 쓴다.
create function public.decide_refund(p_refund uuid, p_amount integer, p_note text) returns void
language plpgsql security definer set search_path = '' as $$
declare
  r public.refunds;
  left_ integer;
begin
  select * into r from public.refunds where id = p_refund for update;
  if not found then raise exception 'refund not found'; end if;
  if r.status not in ('requested', 'redo', 'declined', 'review', 'failed') then raise exception 'status % cannot be decided', r.status; end if;
  if coalesce(p_amount, 0) <= 0 then
    update public.refunds set status = 'closed', answer = left(coalesce(p_note, '맡김 조정 결과 환불하지 않아요'), 300), answered_at = now() where id = r.id;
    perform public.refund_note(r.job_id, '맡김 조정 · 환불 없음');
    if r.customer_id is not null then
      perform public.refund_notify(r.id, 'customer', 'refund_answered', '환불 건을 맡김이 살펴봤어요. 맡김 앱에서 결과를 확인해 주세요.');
    end if;
    return;
  end if;
  left_ := public.refundable(r.job_id);
  if p_amount > left_ then raise exception 'amount over refundable %', left_; end if;
  update public.refunds set status = 'approved', amount = p_amount,
    answer = coalesce(left(p_note, 300), r.answer), answered_at = now(), error = null, claimed_at = null where id = r.id;
  perform public.refund_note(r.job_id, case when r.status = 'failed' then '결제 취소 다시 시도 · ' else '맡김 조정 · 환불 ' end || public.won(p_amount));
end;
$$;
revoke all on function public.decide_refund(uuid, integer, text) from public, anon, authenticated;

-- 기한이 지난 환불 정리 (한 시간마다 · refund-run 도 부름)
--  · 가게가 3일 안에 답하지 않은 요청: 10만 원 이하는 요청대로 환불, 넘으면 맡김 조정
--  · 가게 답(다시 작업·거절)에 손님이 7일 동안 답하지 않으면 그 답대로 끝
create function public.refunds_overdue() returns integer
language plpgsql security definer set search_path = '' as $$
declare
  r record;
  n integer := 0;
  amt integer;
begin
  for r in
    select * from public.refunds where status = 'requested' and requested_at < now() - interval '3 days' for update skip locked
  loop
    amt := least(r.asked, public.refundable(r.job_id));
    if amt > 0 and r.asked <= 100000 then
      update public.refunds set status = 'approved', amount = amt, answer = '가게가 3일 안에 답하지 않아 요청대로 환불해요', answered_at = now() where id = r.id;
      perform public.refund_note(r.job_id, '가게 답이 없어 요청대로 환불해요 · ' || public.won(amt));
      perform public.refund_notify(r.id, 'customer', 'refund_approved',
        '가게가 3일 안에 답하지 않아 요청대로 ' || public.won(amt) || '을 환불해요. 결제 취소가 끝나면 다시 알려 드릴게요.');
      perform public.refund_notify(r.id, 'owner', 'owner_refund_auto',
        '환불 요청에 3일 동안 답이 없어 요청대로 ' || public.won(amt) || '을 환불해요. 정산에서 빠져요.');
    else
      update public.refunds set status = 'review', answer = '가게가 3일 안에 답하지 않아 맡김이 살펴봐요' where id = r.id;
      perform public.refund_note(r.job_id, '가게 답이 없어 맡김 조정으로 넘어갔어요');
      perform public.refund_notify(r.id, 'customer', 'refund_answered', '가게가 3일 안에 답하지 않아 맡김이 살펴봐요. 사진과 기록을 확인한 뒤 연락드릴게요.');
    end if;
    n := n + 1;
  end loop;

  for r in
    select * from public.refunds where status in ('redo', 'declined') and answered_at < now() - interval '7 days' for update skip locked
  loop
    update public.refunds set status = 'closed' where id = r.id;
    perform public.refund_note(r.job_id, '손님 답이 7일 동안 없어 가게 답대로 끝났어요');
    perform public.refund_notify(r.id, 'owner', 'owner_refund_closed', '손님이 7일 동안 답하지 않아 환불 요청이 가게 답대로 끝났어요.');
    n := n + 1;
  end loop;
  return n;
end;
$$;
revoke all on function public.refunds_overdue() from public, anon, authenticated;

-- refund-run 이 가져갈 환불: 금액을 카드 등(cash)과 포인트로 나눠 둔다. 10분 넘게 멈춘 건 다시 가져간다.
create function public.claim_refunds(p_limit integer default 20)
returns table (id uuid, job_id uuid, payment_key text, cash integer, points integer, reason text)
language plpgsql security definer set search_path = '' as $$
declare
  r record;
  p public.payments;
  c integer;
begin
  perform public.refunds_overdue();
  for r in
    select x.* from public.refunds x
    where x.status = 'approved' or (x.status = 'refunding' and x.claimed_at < now() - interval '10 minutes')
    order by x.answered_at limit p_limit for update skip locked
  loop
    select * into p from public.payments where payments.job_id = r.job_id for update;
    if r.status = 'approved' then
      c := least(r.amount, (p.total - p.used_points) - p.cash_refunded);
      update public.refunds set status = 'refunding', cash = c, points = r.amount - c, claimed_at = now(), tries = tries + 1 where refunds.id = r.id;
    else
      c := r.cash;
      update public.refunds set claimed_at = now(), tries = tries + 1 where refunds.id = r.id;
    end if;
    id := r.id; job_id := r.job_id; payment_key := p.pg_tid; cash := c; points := r.amount - c; reason := r.reason;
    return next;
  end loop;
end;
$$;
revoke all on function public.claim_refunds(integer) from public, anon, authenticated;

-- 결제 취소가 끝나면: 금액·수수료·정산·포인트를 고치고 알린다. 두 번 불려도 한 번만.
create function public.finish_refund(p_refund uuid, p_cancel_key text, p_at timestamptz) returns void
language plpgsql security definer set search_path = '' as $$
declare
  r public.refunds;
  p public.payments;
  j public.jobs;
  ref_ public.referrals;
  fee_now integer;
  fee_new integer;
  left_new integer;
  at timestamptz := coalesce(p_at, now());
begin
  select * into r from public.refunds where id = p_refund for update;
  if not found then raise exception 'refund not found'; end if;
  if r.status = 'refunded' then return; end if;
  if r.status <> 'refunding' then raise exception 'refund is %', r.status; end if;
  select * into p from public.payments where job_id = r.job_id for update;
  select * into j from public.jobs where id = r.job_id;

  -- 지금까지 남은 수수료 → 남은 금액 기준 수수료
  fee_now := p.fee - coalesce((select sum(x.fee_back) from public.refunds x where x.job_id = r.job_id and x.status = 'refunded'), 0);
  left_new := p.total - p.refunded - r.amount;
  if left_new < 0 then raise exception 'refund over total'; end if;
  fee_new := round(left_new * p.rate);

  update public.payments set refunded = refunded + r.amount, cash_refunded = cash_refunded + r.cash where job_id = r.job_id;
  update public.refunds set
    status = 'refunded', refunded_at = at, pg_cancel_key = p_cancel_key, error = null,
    fee_back = fee_now - fee_new, payout_back = r.amount - (fee_now - fee_new),
    payout_on = case when p.payout_id is null then p.payout_on else public.next_payout_on(at) end
  where id = r.id;

  -- 포인트: 결제에 쓴 것 돌려주기
  if j.customer_id is not null and r.points > 0 then
    insert into public.point_ledger (user_id, kind, ref, amount, text, at, available_at, expires_at)
    values (j.customer_id, 'refund', r.id::text, r.points, '환불로 돌려받음', at, at, at + interval '365 days')
    on conflict do nothing;
  end if;
  -- 이 결제로 준 포인트 거두기
  if j.customer_id is not null and left_new = 0 then
    perform public.point_take_back(j.customer_id, 'review', r.job_id::text, '환불로 후기 포인트 회수');
  end if;
  if j.customer_id is not null and left_new < 10000 then
    select * into ref_ from public.referrals where invitee_id = j.customer_id and reward_job = r.job_id;
    if found then
      perform public.point_take_back(j.customer_id, 'invited', ref_.inviter_id::text, '환불로 친구 초대 포인트 회수');
      perform public.point_take_back(ref_.inviter_id, 'invite', j.customer_id::text, '친구 결제 환불로 초대 포인트 회수');
    end if;
  end if;

  perform public.refund_note(r.job_id, '환불 완료 ' || public.won(r.amount)
    || case when r.cash > 0 and r.points > 0 then ' (결제 취소 ' || public.won(r.cash) || ' · 포인트 ' || to_char(r.points, 'FM999,999') || 'P)'
            when r.points > 0 then ' (포인트 ' || to_char(r.points, 'FM999,999') || 'P)' else '' end);
  perform public.refund_notify(r.id, 'customer', 'refund_done', '환불 ' || public.won(r.amount) || '이 끝났어요.'
    || case when r.cash > 0 then ' 결제 취소 ' || public.won(r.cash) || '은 결제 수단에 따라 3~7영업일 안에 돌아가요.' else '' end
    || case when r.points > 0 then ' 포인트 ' || to_char(r.points, 'FM999,999') || 'P는 바로 쓸 수 있어요.' else '' end);
  perform public.refund_notify(r.id, 'owner', 'owner_refund_done', '환불 ' || public.won(r.amount) || ' 완료. 정산에서 '
    || public.won(r.amount - (fee_now - fee_new)) || '을 빼요 (수수료 ' || public.won(fee_now - fee_new) || ' 돌려드림).');
end;
$$;
revoke all on function public.finish_refund(uuid, text, timestamptz) from public, anon, authenticated;

create function public.fail_refund(p_refund uuid, p_message text) returns void
language plpgsql security definer set search_path = '' as $$
declare
  r public.refunds;
begin
  update public.refunds set status = 'failed', error = left(coalesce(p_message, ''), 300), claimed_at = null
  where id = p_refund and status = 'refunding'
  returning * into r;
  if found then
    perform public.refund_note(r.job_id, '결제 취소가 되지 않아 맡김이 확인하고 있어요');
  end if;
end;
$$;
revoke all on function public.fail_refund(uuid, text) from public, anon, authenticated;

-- ── 정산: 환불을 빼고 묶는다 ─────────────────────────────────
-- 가게마다, 입금일이 된 결제(+)와 환불(−)을 한 줄로. 합이 0원 이하이면 묶지 않고 다음 정산으로 넘긴다.
create or replace function public.build_payouts(p_day date default null) returns integer
language plpgsql security definer set search_path = '' as $$
declare
  d date := coalesce(p_day, (now() at time zone 'Asia/Seoul')::date);
  s record;
  pid uuid;
  acc public.shop_payout_accounts;
  n integer := 0;
begin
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

-- 운영자용: 정산에서 빼지 못하고 남은 금액(가게가 맡김에 돌려줄 돈)
create view public.shop_owed with (security_invoker = true) as
  select jb.shop_id, s.name as shop_name, sum(x.amount)::integer as net
  from (
    select pm.job_id, pm.payout as amount from public.payments pm where pm.payout_id is null
    union all
    select rf.job_id, -rf.payout_back from public.refunds rf where rf.status = 'refunded' and rf.payout_id is null
  ) x join public.jobs jb on jb.id = x.job_id join public.shops s on s.id = jb.shop_id
  group by jb.shop_id, s.name
  having sum(x.amount) < 0;
revoke all on public.shop_owed from public, anon, authenticated;

-- 서버 함수(service role)만
grant execute on function public.claim_refunds(integer) to service_role;
grant execute on function public.finish_refund(uuid, text, timestamptz) to service_role;
grant execute on function public.fail_refund(uuid, text) to service_role;
grant execute on function public.decide_refund(uuid, integer, text) to service_role;
grant execute on function public.refunds_overdue() to service_role;
grant select on public.refunds to service_role;
grant select on public.shop_owed to service_role;

do $$
begin
  if exists (select 1 from pg_extension where extname = 'pg_cron') then
    perform cron.schedule('refunds-overdue', '20 * * * *', 'select public.refunds_overdue()');
  end if;
end;
$$;
