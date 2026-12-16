-- 로그인한 사람의 기본 정보. 같은 사람이 손님이면서 사장님일 수 있어서 역할은 배열로 둔다.
create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  roles text[] not null default '{}',
  created_at timestamptz not null default now()
);

alter table public.profiles enable row level security;

-- 새 테이블은 자동으로 열리지 않게 해 두었으니, 앱이 쓰는 권한만 직접 준다.
grant select on public.profiles to authenticated;

create policy "본인 프로필 읽기" on public.profiles
  for select to authenticated using (id = (select auth.uid()));

-- 가입하면 프로필 줄을 자동으로 만든다.
create function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  insert into public.profiles (id) values (new.id) on conflict do nothing;
  return new;
end;
$$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- 약관 동의 기록. 지우거나 고치지 않고 쌓기만 한다(철회도 새 줄로 남긴다).
create table public.consents (
  id bigint generated always as identity primary key,
  user_id uuid not null references auth.users (id) on delete cascade,
  app text not null check (app in ('customer', 'owner')),
  key text not null check (key in ('age14', 'terms', 'privacy', 'finance', 'marketing')),
  agreed boolean not null,
  agreed_at timestamptz not null default now()
);

create index consents_user_idx on public.consents (user_id, key, agreed_at desc);

alter table public.consents enable row level security;

grant select, insert on public.consents to authenticated;

create policy "본인 동의 남기기" on public.consents
  for insert to authenticated with check (user_id = (select auth.uid()));

create policy "본인 동의 보기" on public.consents
  for select to authenticated using (user_id = (select auth.uid()));
