-- 맡김 운영자 관리 페이지 (matgim.app/admin) 가 부르는 함수들.
--
-- 지키는 방법 (화면이 아니라 DB 가 막는다)
--   1. 운영자 명단(public.admins)에 든 계정만. 명단은 앱·API 로는 못 바꾸고 SQL Editor 에서만 넣고 뺀다.
--   2. 2단계 인증(OTP 앱 6자리)까지 마친 로그인(aal2)만. 비밀번호가 새도 OTP 없이는 아무것도 못 한다.
--   3. 운영자 함수는 모두 이 두 가지를 먼저 확인하고, 바꾸는 일은 모두 public.admin_log 에 남긴다 (고치거나 지울 수 없음).
--   4. 정산 계좌(은행·계좌·예금주·통장 사본)가 바뀌면 확인 표시가 자동으로 풀린다.
--      확인되지 않은 계좌, 또는 정산 줄에 적힌 계좌가 지금 계좌와 다르면 '보냄·입금됨' 으로 못 바꾼다.
--
-- 운영자 넣기 (SQL Editor):
--   insert into public.admins (user_id, note) select id, '대표' from auth.users where email = '운영자 이메일';
-- 빼기:
--   delete from public.admins where user_id = (select id from auth.users where email = '운영자 이메일');

-- ── 1. 명단 · 기록 ─────────────────────────────────────────
create table public.admins (
  user_id uuid primary key references auth.users (id) on delete cascade,
  note text not null default '' check (char_length(note) <= 40),
  created_at timestamptz not null default now()
);
alter table public.admins enable row level security;
revoke all on public.admins from public, anon, authenticated;

create table public.admin_log (
  id bigint generated always as identity primary key,
  admin_id uuid,
  action text not null,
  target text,
  detail jsonb not null default '{}'::jsonb,
  at timestamptz not null default now()
);
create index admin_log_at_idx on public.admin_log (at desc);
alter table public.admin_log enable row level security;
revoke all on public.admin_log from public, anon, authenticated;

-- 명단에 있고 2단계 인증까지 마친 로그인인가
create function public.is_admin() returns boolean
language sql stable security definer set search_path = '' as $$
  select coalesce((select auth.jwt()) ->> 'aal', '') = 'aal2'
     and exists (select 1 from public.admins where user_id = (select auth.uid()));
$$;
revoke all on function public.is_admin() from public, anon, authenticated;
-- 저장소 정책이 로그인한 사람 권한으로 부르므로 authenticated 에만 연다 (자기 자신에 대한 참/거짓만 알려줌)
grant execute on function public.is_admin() to authenticated;

create function public.admin_guard() returns uuid
language plpgsql stable security definer set search_path = '' as $$
begin
  if not public.is_admin() then
    raise exception 'admin only' using errcode = '42501';
  end if;
  return (select auth.uid());
end;
$$;
revoke all on function public.admin_guard() from public, anon, authenticated;

create function public.admin_note(p_action text, p_target text, p_detail jsonb) returns void
language sql security definer set search_path = '' as $$
  insert into public.admin_log (admin_id, action, target, detail)
  values ((select auth.uid()), p_action, p_target, coalesce(p_detail, '{}'::jsonb));
$$;
revoke all on function public.admin_note(text, text, jsonb) from public, anon, authenticated;

-- 화면이 '들어갈 수 있는지' 만 묻는다 (명단·2단계 둘 다 되어야 true)
create function public.admin_whoami() returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('ok', public.is_admin(), 'aal', coalesce((select auth.jwt()) ->> 'aal', ''));
$$;

-- ── 2. 정산 계좌 보호 ───────────────────────────────────────
-- 은행·계좌·예금주·통장 사본이 바뀌면 확인을 푼다 (확인 뒤 남의 계좌로 바꿔치기 막기)
create function public.payout_account_reverify() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if (new.bank, new.account, new.holder, new.bankbook_path) is distinct from (old.bank, old.account, old.holder, old.bankbook_path) then
    new.verified_at := null;
  end if;
  return new;
end;
$$;
revoke all on function public.payout_account_reverify() from public, anon, authenticated;
create trigger payout_account_reverify before update on public.shop_payout_accounts
  for each row execute function public.payout_account_reverify();

-- 앱에서 새로 넣는 계좌는 늘 '확인 전'
create function public.payout_account_new() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if not public.is_admin() then new.verified_at := null; end if;
  return new;
end;
$$;
revoke all on function public.payout_account_new() from public, anon, authenticated;
create trigger payout_account_new before insert on public.shop_payout_accounts
  for each row execute function public.payout_account_new();

-- ── 3. 요약 ────────────────────────────────────────────────
create function public.admin_summary() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  today date := (now() at time zone 'Asia/Seoul')::date;
begin
  perform public.admin_guard();
  return jsonb_build_object(
    'refunds', (select count(*) from public.refunds where status in ('review', 'failed')),
    'refundsOpen', (select count(*) from public.refunds where status in ('requested', 'redo', 'declined', 'review', 'approved', 'refunding', 'failed')),
    'reports', (select count(*) from public.review_report_queue),
    'preregs', (select count(*) from public.preregistrations where status = 'new'),
    'accounts', (select count(*) from public.shop_payout_accounts where verified_at is null),
    'payoutsReady', (select count(*) from public.payouts where status = 'ready'),
    'payoutsReadyAmount', (select coalesce(sum(amount), 0) from public.payouts where status = 'ready'),
    'payoutsRequested', (select count(*) from public.payouts where status = 'requested'),
    'payoutsHeld', (select count(*) from public.payouts where status in ('held', 'failed')),
    'payoutsHeldAmount', (select coalesce(sum(amount), 0) from public.payouts where status in ('held', 'failed')),
    'shops', (select count(*) from public.shops where closed_at is null),
    'shopsNew7', (select count(*) from public.shops where created_at >= now() - interval '7 days'),
    'jobsToday', (select count(*) from public.jobs where (created_at at time zone 'Asia/Seoul')::date = today),
    'paid30', (select coalesce(sum(total - refunded), 0) from public.payments where paid_at >= now() - interval '30 days'),
    'fee30', (select coalesce(sum(fee), 0) from public.payments where paid_at >= now() - interval '30 days'),
    'count30', (select count(*) from public.payments where paid_at >= now() - interval '30 days')
  );
end;
$$;

-- ── 4. 환불 조정 ───────────────────────────────────────────
create function public.admin_refunds(p_all boolean default false) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  perform public.admin_guard();
  return coalesce((
    select jsonb_agg(x order by x.sort, x.requested_at desc) from (
      select r.id, r.status, r.opened_by, r.reason, r.detail, r.photo, r.asked, r.amount, r.answer, r.error,
             r.requested_at, r.answered_at, r.refunded_at,
             case r.status when 'review' then 0 when 'failed' then 1 when 'requested' then 2 when 'redo' then 3 when 'declined' then 4 else 5 end as sort,
             s.name as shop, s.phone as shop_phone, j.id as job_id, j.item, j.service,
             right(regexp_replace(j.customer_phone, '\D', '', 'g'), 4) as customer_tail,
             p.total as paid, p.refunded, public.refundable(r.job_id) as refundable
      from public.refunds r
      join public.jobs j on j.id = r.job_id
      join public.shops s on s.id = j.shop_id
      left join public.payments p on p.job_id = r.job_id
      where p_all or r.status in ('requested', 'redo', 'declined', 'review', 'failed')
      order by r.requested_at desc
      limit 300
    ) x
  ), '[]'::jsonb);
end;
$$;

create function public.admin_decide_refund(p_refund uuid, p_amount integer, p_note text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform public.admin_guard();
  if p_note is not null and char_length(p_note) > 300 then raise exception 'note too long'; end if;
  perform public.decide_refund(p_refund, coalesce(p_amount, 0), nullif(trim(p_note), ''));
  perform public.admin_note('refund', p_refund::text, jsonb_build_object('amount', coalesce(p_amount, 0), 'note', p_note));
end;
$$;

-- ── 5. 후기 신고 ───────────────────────────────────────────
create function public.admin_reports() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  perform public.admin_guard();
  return coalesce((select jsonb_agg(to_jsonb(q)) from public.review_report_queue q), '[]'::jsonb);
end;
$$;

create function public.admin_decide_report(p_review uuid, p_hide boolean) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform public.admin_guard();
  if not exists (select 1 from public.reviews where id = p_review) then raise exception 'review not found'; end if;
  perform public.decide_review_report(p_review, coalesce(p_hide, false));
  perform public.admin_note(case when p_hide then 'review_hide' else 'review_keep' end, p_review::text, '{}'::jsonb);
end;
$$;

-- ── 6. 입점 신청 ───────────────────────────────────────────
create function public.admin_preregs(p_status text default null) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  perform public.admin_guard();
  return coalesce((
    select jsonb_agg(to_jsonb(x) order by x.created_at desc) from (
      select id, shop_name, industry, region, phone, owner_name, memo, source, status, note, created_at
      from public.preregistrations
      where p_status is null or status = p_status
      order by created_at desc limit 500
    ) x
  ), '[]'::jsonb);
end;
$$;

create function public.admin_set_prereg(p_id bigint, p_status text, p_note text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform public.admin_guard();
  if p_status not in ('new', 'called', 'joined', 'no') then raise exception 'bad status'; end if;
  if p_note is not null and char_length(p_note) > 300 then raise exception 'note too long'; end if;
  update public.preregistrations set status = p_status, note = nullif(trim(p_note), ''), updated_at = now() where id = p_id;
  if not found then raise exception 'not found'; end if;
  perform public.admin_note('prereg', p_id::text, jsonb_build_object('status', p_status));
end;
$$;

-- ── 7. 가게 · 정산 계좌 ────────────────────────────────────
create function public.admin_shops(p_q text default '', p_unverified boolean default false) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  q text := lower(trim(coalesce(p_q, '')));
begin
  perform public.admin_guard();
  return coalesce((
    select jsonb_agg(to_jsonb(x) order by x.created_at desc) from (
      select s.id, s.name, s.industry, s.phone, s.address, s.biz_no, s.owner_name, s.created_at, s.closed_at,
             coalesce(st.regulars, 0) as regulars, coalesce(st.reviews, 0) as reviews, public.shop_rate(s.id) as rate,
             a.bank, a.account, a.holder, a.bankbook_path, a.verified_at, (a.shop_id is not null) as has_account
      from public.shops s
      left join public.shop_payout_accounts a on a.shop_id = s.id
      left join lateral public.shop_stats(s.id) st on true
      where (q = '' or position(q in lower(s.name)) > 0 or position(q in s.phone) > 0
             or position(q in regexp_replace(s.biz_no, '\D', '', 'g')) > 0 or position(q in lower(s.owner_name)) > 0)
        and (not p_unverified or (a.shop_id is not null and a.verified_at is null))
      order by s.created_at desc limit 300
    ) x
  ), '[]'::jsonb);
end;
$$;

-- 통장 사본과 사업자 정보를 대조한 뒤 확인 / 확인 풀기
create function public.admin_verify_account(p_shop uuid, p_ok boolean) returns void
language plpgsql security definer set search_path = '' as $$
declare
  a public.shop_payout_accounts;
begin
  perform public.admin_guard();
  select * into a from public.shop_payout_accounts where shop_id = p_shop for update;
  if not found then raise exception 'no account'; end if;
  if p_ok and a.bankbook_path is null then raise exception 'no bankbook'; end if;
  update public.shop_payout_accounts set verified_at = case when p_ok then now() end where shop_id = p_shop;
  perform public.admin_note(case when p_ok then 'account_ok' else 'account_unverify' end, p_shop::text,
    jsonb_build_object('bank', a.bank, 'account', a.account, 'holder', a.holder));
end;
$$;

-- ── 8. 정산 ────────────────────────────────────────────────
create function public.admin_payouts(p_status text default null) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  perform public.admin_guard();
  return coalesce((
    select jsonb_agg(to_jsonb(x) order by x.payout_on desc, x.shop) from (
      select p.id, p.payout_on, p.amount, p.count, p.status, p.bank, p.account, p.holder, p.note, p.created_at, p.done_at,
             s.id as shop_id, s.name as shop, s.biz_no,
             a.verified_at is not null as verified,
             (a.shop_id is not null and (p.bank, p.account, p.holder) is not distinct from (a.bank, a.account, a.holder)) as same_account
      from public.payouts p
      join public.shops s on s.id = p.shop_id
      left join public.shop_payout_accounts a on a.shop_id = p.shop_id
      where case when p_status is null then p.status <> 'paid' or p.done_at >= now() - interval '60 days' else p.status = p_status end
      order by p.payout_on desc limit 500
    ) x
  ), '[]'::jsonb);
end;
$$;

-- 정산 줄의 계좌를 지금 계좌로 다시 채운다 (계좌가 없어 멈춘 줄, 계좌가 바뀐 줄)
create function public.admin_refill_payout(p_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare
  p public.payouts;
  a public.shop_payout_accounts;
begin
  perform public.admin_guard();
  select * into p from public.payouts where id = p_id for update;
  if not found then raise exception 'not found'; end if;
  if p.status not in ('ready', 'held', 'failed') then raise exception 'status % cannot be refilled', p.status; end if;
  select * into a from public.shop_payout_accounts where shop_id = p.shop_id;
  if not found then raise exception 'no account'; end if;
  update public.payouts set bank = a.bank, account = a.account, holder = a.holder,
    status = case when p.status = 'held' then 'ready' else p.status end
  where id = p_id;
  perform public.admin_note('payout_refill', p_id::text,
    jsonb_build_object('from', jsonb_build_object('bank', p.bank, 'account', p.account, 'holder', p.holder),
                       'to', jsonb_build_object('bank', a.bank, 'account', a.account, 'holder', a.holder)));
end;
$$;

-- ready → requested(지급대행에 올림) → paid(들어감) / failed(실패) · failed → requested(다시) · ready/failed → held(멈춤)
create function public.admin_set_payout(p_id uuid, p_status text, p_note text default null) returns void
language plpgsql security definer set search_path = '' as $$
declare
  p public.payouts;
  a public.shop_payout_accounts;
begin
  perform public.admin_guard();
  if p_note is not null and char_length(p_note) > 200 then raise exception 'note too long'; end if;
  select * into p from public.payouts where id = p_id for update;
  if not found then raise exception 'not found'; end if;
  if not (
       (p.status = 'ready' and p_status in ('requested', 'paid', 'held'))
    or (p.status = 'requested' and p_status in ('paid', 'failed'))
    or (p.status = 'failed' and p_status in ('requested', 'paid', 'held'))
  ) then
    raise exception 'cannot change % to %', p.status, p_status;
  end if;
  if p_status in ('requested', 'paid') then
    select * into a from public.shop_payout_accounts where shop_id = p.shop_id;
    if not found or a.verified_at is null then raise exception 'account not verified'; end if;
    if (p.bank, p.account, p.holder) is distinct from (a.bank, a.account, a.holder) then raise exception 'account changed'; end if;
  end if;
  if p_status in ('failed', 'held') and coalesce(trim(p_note), '') = '' then raise exception 'note required'; end if;
  update public.payouts set status = p_status,
    note = coalesce(nullif(trim(p_note), ''), note),
    done_at = case when p_status = 'paid' then now() else done_at end
  where id = p_id;
  perform public.admin_note('payout_' || p_status, p_id::text,
    jsonb_build_object('amount', p.amount, 'bank', p.bank, 'account', p.account, 'note', p_note));
end;
$$;

-- ── 9. 기록 보기 ───────────────────────────────────────────
create function public.admin_log_list(p_limit integer default 200) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  perform public.admin_guard();
  return coalesce((
    select jsonb_agg(to_jsonb(x) order by x.at desc) from (
      select l.id, l.at, l.action, l.target, l.detail, coalesce(ad.note, '') as admin
      from public.admin_log l left join public.admins ad on ad.user_id = l.admin_id
      order by l.at desc limit least(greatest(coalesce(p_limit, 200), 1), 1000)
    ) x
  ), '[]'::jsonb);
end;
$$;

-- ── 10. 권한 ───────────────────────────────────────────────
-- 운영자 함수는 로그인한 사람만 부를 수 있고, 안에서 명단·2단계 인증을 다시 확인한다
do $$
declare
  f regprocedure;
begin
  for f in
    select p.oid::regprocedure from pg_proc p join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public' and p.proname in (
      'admin_whoami', 'admin_summary', 'admin_refunds', 'admin_decide_refund', 'admin_reports', 'admin_decide_report',
      'admin_preregs', 'admin_set_prereg', 'admin_shops', 'admin_verify_account', 'admin_payouts', 'admin_refill_payout',
      'admin_set_payout', 'admin_log_list')
  loop
    execute format('revoke all on function %s from public, anon, authenticated', f);
    execute format('grant execute on function %s to authenticated', f);
  end loop;
end;
$$;

-- 운영자는 통장 사본(owner-docs)과 환불 사진(job-photos)을 볼 수 있다. 화면은 60초짜리 서명 주소로만 연다.
create policy "운영자 서류 보기" on storage.objects for select to authenticated
  using (bucket_id in ('owner-docs', 'job-photos') and public.is_admin());
