-- 사장님 가게와 맡은 일. 앱의 packages/core/src/biz/types.ts 와 같은 모양.
-- 돈이 오가는 값(결제·수수료·정산)은 앱이 직접 쓰지 못하고, 서버(결제 웹훅)만 쓴다.

create table public.shops (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users (id) on delete cascade,
  industry text not null check (industry in ('pet','car','wash','phone','home','move','clean','fix')),
  name text not null,
  phone text not null,
  address text not null,
  address_detail text not null default '',
  biz_no text not null,
  owner_name text not null,
  created_at timestamptz not null default now(),
  unique (owner_id)
);

-- 정산 계좌는 사장님 본인과 서버만 본다 (손님에게 보이는 가게 정보와 나눠 둔다).
create table public.shop_payout_accounts (
  shop_id uuid primary key references public.shops (id) on delete cascade,
  bank text not null,
  account text not null,
  holder text not null,
  verified_at timestamptz
);

create table public.jobs (
  id uuid primary key default gen_random_uuid(),
  shop_id uuid not null references public.shops (id) on delete cascade,
  customer_phone text not null,
  customer_id uuid references auth.users (id),
  item text not null default '',
  service text not null,
  base_price integer not null check (base_price >= 0),
  note text not null default '',
  stage smallint not null default 0 check (stage between 0 and 4),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index jobs_shop_idx on public.jobs (shop_id, created_at desc);

create table public.job_photos (
  id uuid primary key default gen_random_uuid(),
  job_id uuid not null references public.jobs (id) on delete cascade,
  kind text not null check (kind in ('before','after','extra')),
  path text not null,
  created_at timestamptz not null default now()
);

create table public.job_extras (
  id uuid primary key default gen_random_uuid(),
  job_id uuid not null references public.jobs (id) on delete cascade,
  title text not null,
  amount integer not null check (amount > 0),
  reason text not null,
  alt text not null default '',
  photo_path text,
  status text not null default 'pending' check (status in ('pending','approved','declined')),
  requested_at timestamptz not null default now(),
  decided_at timestamptz
);

-- 기록은 지우지 않고 쌓는다 (분쟁 때 증거).
create table public.job_events (
  id bigint generated always as identity primary key,
  job_id uuid not null references public.jobs (id) on delete cascade,
  text text not null,
  created_at timestamptz not null default now()
);

create table public.payments (
  job_id uuid primary key references public.jobs (id),
  total integer not null,
  rate numeric(5,4) not null,
  fee integer not null,
  payout integer not null,
  paid_at timestamptz not null,
  payout_on date not null,
  pg_tid text
);

alter table public.shops enable row level security;
alter table public.shop_payout_accounts enable row level security;
alter table public.jobs enable row level security;
alter table public.job_photos enable row level security;
alter table public.job_extras enable row level security;
alter table public.job_events enable row level security;
alter table public.payments enable row level security;

create function public.my_shop(s uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.shops where id = s and owner_id = (select auth.uid()));
$$;

create function public.my_job(j uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.jobs jb join public.shops sh on sh.id = jb.shop_id
    where jb.id = j and (sh.owner_id = (select auth.uid()) or jb.customer_id = (select auth.uid()))
  );
$$;

-- 가게: 사장님은 자기 가게를 쓰고, 로그인한 손님은 가게 정보(계좌 제외)를 본다.
grant select on public.shops to authenticated;
grant insert, update (industry, name, phone, address, address_detail, biz_no, owner_name) on public.shops to authenticated;
create policy "가게 보기" on public.shops for select to authenticated using (true);
create policy "내 가게 만들기" on public.shops for insert to authenticated with check (owner_id = (select auth.uid()));
create policy "내 가게 고치기" on public.shops for update to authenticated using (owner_id = (select auth.uid()));

grant select, insert, update (bank, account, holder) on public.shop_payout_accounts to authenticated;
create policy "내 정산 계좌" on public.shop_payout_accounts for all to authenticated
  using (public.my_shop(shop_id)) with check (public.my_shop(shop_id));

-- 맡은 일: 사장님이 만들고 단계를 바꾼다. 손님은 자기 일만 본다.
grant select, insert on public.jobs to authenticated;
grant update (item, service, base_price, note, stage, updated_at) on public.jobs to authenticated;
create policy "맡은 일 보기" on public.jobs for select to authenticated using (public.my_job(id));
create policy "맡은 일 만들기" on public.jobs for insert to authenticated with check (public.my_shop(shop_id));
-- 마지막 단계(4, 결제·인도)는 결제 웹훅만 바꾼다.
create policy "맡은 일 진행" on public.jobs for update to authenticated
  using (public.my_shop(shop_id)) with check (public.my_shop(shop_id) and stage <= 3);

grant select, insert on public.job_photos to authenticated;
create policy "사진 보기" on public.job_photos for select to authenticated using (public.my_job(job_id));
create policy "사진 올리기" on public.job_photos for insert to authenticated
  with check (exists (select 1 from public.jobs j where j.id = job_id and public.my_shop(j.shop_id)));

-- 추가 작업: 사장님이 요청만 하고, 동의·거절은 손님 문자 인증을 거친 서버 함수가 바꾼다.
grant select, insert on public.job_extras to authenticated;
create policy "추가 작업 보기" on public.job_extras for select to authenticated using (public.my_job(job_id));
create policy "추가 작업 요청" on public.job_extras for insert to authenticated
  with check (status = 'pending' and exists (select 1 from public.jobs j where j.id = job_id and public.my_shop(j.shop_id)));

grant select, insert on public.job_events to authenticated;
create policy "기록 보기" on public.job_events for select to authenticated using (public.my_job(job_id));
-- 손님 쪽 기록(동의·결제)은 서버 함수가 남긴다.
create policy "기록 남기기" on public.job_events for insert to authenticated
  with check (exists (select 1 from public.jobs j where j.id = job_id and public.my_shop(j.shop_id)));

-- 결제·정산: 읽기만. 쓰기는 결제 웹훅(service role)만.
grant select on public.payments to authenticated;
create policy "결제 보기" on public.payments for select to authenticated using (public.my_job(job_id));
