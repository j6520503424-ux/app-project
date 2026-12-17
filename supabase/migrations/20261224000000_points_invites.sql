-- 맡김 포인트와 친구 초대. 앱의 packages/core/src/market/points.ts · invite.ts 와 같은 규칙.
-- · 포인트는 내역(point_ledger)만 쌓는다. 손님은 읽기만 하고, 넣는 건 서버(트리거·결제 웹훅)만.
-- · 후기 포인트 500P, 친구 초대 1,000P(둘 다)는 결제 7일 뒤에 쓸 수 있고 그날부터 1년 뒤 사라진다.
-- · 한 번 결제에 결제 금액의 절반, 5,000P까지 쓴다 (결제 웹훅이 point_usable 로 확인).
-- · 포인트로 깎인 돈은 맡김이 채운다: 가게 입금액(payout)은 total 기준 그대로.

-- 결제에 쓴 포인트와 결제 수단
alter table public.payments
  add column used_points integer not null default 0 check (used_points >= 0),
  add column method text,
  add constraint payments_points_le_half check (used_points <= total / 2 and used_points <= 5000);

create table public.point_ledger (
  id bigint generated always as identity primary key,
  user_id uuid not null references auth.users (id) on delete cascade,
  amount integer not null check (amount <> 0),
  -- review 후기 · invite 초대한 사람 · invited 초대받은 친구 · signup 가입 · use 결제에 사용 · expire 기간 지남 · revoke 회수 · admin 운영
  kind text not null check (kind in ('review', 'invite', 'invited', 'signup', 'use', 'expire', 'revoke', 'admin')),
  text text not null,
  -- 같은 일로 두 번 주지 않게: 후기·사용은 job id, 초대는 친구 id
  ref text not null default '',
  at timestamptz not null default now(),
  available_at timestamptz,
  expires_at timestamptz,
  check ((amount > 0) = (available_at is not null and expires_at is not null))
);
create unique index point_ledger_once on public.point_ledger (user_id, kind, ref) where kind in ('review', 'invite', 'invited', 'use', 'signup');
create index point_ledger_user_idx on public.point_ledger (user_id, at desc);
alter table public.point_ledger enable row level security;
grant select on public.point_ledger to authenticated;
create policy "내 포인트 내역" on public.point_ledger for select to authenticated using (user_id = (select auth.uid()));

-- 적립 한 줄: 결제 7일 뒤(또는 더 늦은 때)부터 1년
create function public.point_earn(u uuid, k text, r text, amt integer, txt text, avail timestamptz)
returns void language sql security definer set search_path = '' as $$
  insert into public.point_ledger (user_id, kind, ref, amount, text, available_at, expires_at)
  values (u, k, r, amt, txt, avail, avail + interval '365 days')
  on conflict do nothing;
$$;
revoke all on function public.point_earn from public, anon, authenticated;

-- 지금 쓸 수 있는 포인트 (들어온 것 − 쓴 것 − 사라진 것). 사라짐 줄은 매일 도는 작업이 points.ts 와 같은 계산으로 넣는다.
create function public.point_balance(u uuid) returns integer
language sql stable security definer set search_path = '' as $$
  select coalesce(sum(amount), 0)::integer from public.point_ledger
  where user_id = u and (amount < 0 or available_at <= now());
$$;
revoke all on function public.point_balance from public, anon;
grant execute on function public.point_balance to authenticated;

-- 이번 결제에 쓸 수 있는 최대 포인트 (결제 웹훅이 확인)
create function public.point_usable(u uuid, total integer) returns integer
language sql stable security definer set search_path = '' as $$
  select greatest(0, least(public.point_balance(u), total / 2, 5000));
$$;
revoke all on function public.point_usable from public, anon, authenticated;

-- 초대 코드: 손님마다 하나, 처음 열 때 만든다 (헷갈리는 0·O·1·I·L 뺀 6자리)
create table public.invite_codes (
  user_id uuid primary key references auth.users (id) on delete cascade,
  code text not null unique check (code ~ '^[A-HJKMNP-Z2-9]{6}$'),
  created_at timestamptz not null default now()
);
alter table public.invite_codes enable row level security;
grant select on public.invite_codes to authenticated;
create policy "내 초대 코드" on public.invite_codes for select to authenticated using (user_id = (select auth.uid()));

create function public.my_invite_code() returns text
language plpgsql security definer set search_path = '' as $$
declare
  me uuid := (select auth.uid());
  c text;
  abc constant text := 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
begin
  if me is null then raise exception '로그인이 필요해요.'; end if;
  select code into c from public.invite_codes where user_id = me;
  if c is not null then return c; end if;
  loop
    c := '';
    for i in 1..6 loop
      c := c || substr(abc, 1 + floor(random() * length(abc))::int, 1);
    end loop;
    begin
      insert into public.invite_codes (user_id, code) values (me, c);
      return c;
    exception when unique_violation then
      -- 코드가 겹치면 다시 (같은 사람이 동시에 두 번 부르면 이미 있는 코드를 돌려준다)
      select code into c from public.invite_codes where user_id = me;
      if c is not null then return c; end if;
    end;
  end loop;
end;
$$;
revoke all on function public.my_invite_code from public, anon;
grant execute on function public.my_invite_code to authenticated;

-- 누가 누구를 초대했나. 넣기는 use_invite_code 로만.
create table public.referrals (
  invitee_id uuid primary key references auth.users (id) on delete cascade,
  inviter_id uuid not null references auth.users (id) on delete cascade,
  code text not null,
  created_at timestamptz not null default now(),
  -- 친구 첫 결제로 포인트를 준 때
  rewarded_at timestamptz,
  -- 이번 달 한도(10명)를 넘어 초대한 사람은 못 받음
  inviter_capped boolean not null default false,
  check (invitee_id <> inviter_id)
);
create index referrals_inviter_idx on public.referrals (inviter_id, rewarded_at);
alter table public.referrals enable row level security;
grant select on public.referrals to authenticated;
create policy "내가 초대했거나 초대받은 것" on public.referrals for select to authenticated
  using (invitee_id = (select auth.uid()) or inviter_id = (select auth.uid()));

-- 초대 코드 넣기: 가입 30일 안, 첫 결제 전, 내 코드 아님, 한 번만
create function public.use_invite_code(c text) returns void
language plpgsql security definer set search_path = '' as $$
declare
  me uuid := (select auth.uid());
  who uuid;
  cc text := upper(regexp_replace(coalesce(c, ''), '\s', '', 'g'));
begin
  if me is null then raise exception '로그인이 필요해요.'; end if;
  if exists (select 1 from public.referrals where invitee_id = me) then raise exception '이미 초대 코드를 넣었어요.'; end if;
  if exists (select 1 from public.jobs j join public.payments p on p.job_id = j.id where j.customer_id = me) then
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
revoke all on function public.use_invite_code from public, anon;
grant execute on function public.use_invite_code to authenticated;

-- 결제가 들어오면: 쓴 포인트 빼기 + 초대받은 손님의 첫 결제(1만 원 이상)면 둘 다 1,000P
create function public.payments_points() returns trigger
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
  -- 첫 결제일 때만 (이 결제 말고 다른 결제가 있으면 끝)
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
  update public.referrals set rewarded_at = now(), inviter_capped = (month_count >= 10) where invitee_id = cust;
  return new;
end;
$$;
create trigger payments_points after insert on public.payments
  for each row execute function public.payments_points();

-- 후기를 쓰면 500P (0원 작업은 없음). 결제 7일 뒤, 후기를 더 늦게 썼으면 쓴 때부터.
create function public.reviews_points() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  p public.payments%rowtype;
begin
  select * into p from public.payments where job_id = new.job_id;
  if not found or p.total <= 0 then return new; end if;
  perform public.point_earn(new.customer_id, 'review', new.job_id::text, 500, '후기 포인트',
    greatest(p.paid_at + interval '7 days', new.created_at));
  return new;
end;
$$;
create trigger reviews_points after insert on public.reviews
  for each row execute function public.reviews_points();

-- 결제를 취소(환불)하면 그 결제로 준 포인트 중 아직 안 들어온 것을 거둔다 → 환불 처리 함수에서
-- point_ledger 에 kind='revoke' 줄을 넣는다 (실제 환불 연동 때 만든다).
