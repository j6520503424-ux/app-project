-- 사장님 사전 입점 신청 (광고 → site/index.html 의 신청서). 로그인 없이 신청한다.
-- 신청 목록은 Supabase → Table Editor → preregistrations 에서 본다. 앱 사용자는 읽을 수 없다.

create table public.preregistrations (
  id bigint generated always as identity primary key,
  shop_name text not null check (char_length(shop_name) between 1 and 40),
  industry text not null check (char_length(industry) between 1 and 30),
  region text not null check (char_length(region) between 1 and 30),
  phone text not null unique check (phone ~ '^01[016789][0-9]{7,8}$'),
  owner_name text check (char_length(owner_name) <= 20),
  memo text check (char_length(memo) <= 300),
  -- 어느 광고로 왔는지 (?src=insta_a 처럼 주소 끝에 붙인 값)
  source text check (char_length(source) <= 40),
  -- 개인정보 수집·이용 동의 시각
  agreed_at timestamptz not null default now(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  -- 운영자 메모: 연락함·입점함 등
  status text not null default 'new' check (status in ('new', 'called', 'joined', 'no')),
  note text
);
alter table public.preregistrations enable row level security;
revoke all on public.preregistrations from public, anon, authenticated;

-- 신청서가 부르는 함수. 같은 번호로 다시 내면 내용을 고친다.
create function public.pre_register(p_shop text, p_industry text, p_region text, p_phone text, p_name text, p_memo text, p_source text, p_agree boolean)
returns text language plpgsql security definer set search_path = '' as $$
declare
  ph text := public.kr_phone(p_phone);
  again boolean;
begin
  if not coalesce(p_agree, false) then raise exception '개인정보 수집·이용에 동의해 주세요.'; end if;
  if ph !~ '^01[016789][0-9]{7,8}$' then raise exception '휴대폰 번호를 확인해 주세요.'; end if;
  if coalesce(trim(p_shop), '') = '' then raise exception '가게 이름을 적어 주세요.'; end if;
  if coalesce(trim(p_industry), '') = '' or coalesce(trim(p_region), '') = '' then raise exception '업종과 지역을 골라 주세요.'; end if;
  -- 한꺼번에 밀어 넣는 것 막기
  if (select count(*) from public.preregistrations where created_at > now() - interval '1 minute') > 30 then
    raise exception '잠시 뒤에 다시 신청해 주세요.';
  end if;
  again := exists (select 1 from public.preregistrations where phone = ph);
  insert into public.preregistrations (shop_name, industry, region, phone, owner_name, memo, source)
  values (left(trim(p_shop), 40), left(trim(p_industry), 30), left(trim(p_region), 30), ph,
          nullif(left(trim(coalesce(p_name, '')), 20), ''), nullif(left(trim(coalesce(p_memo, '')), 300), ''), nullif(left(coalesce(p_source, ''), 40), ''))
  on conflict (phone) do update set shop_name = excluded.shop_name, industry = excluded.industry, region = excluded.region,
    owner_name = coalesce(excluded.owner_name, public.preregistrations.owner_name), memo = coalesce(excluded.memo, public.preregistrations.memo),
    agreed_at = now(), updated_at = now();
  return case when again then 'updated' else 'ok' end;
end;
$$;
revoke all on function public.pre_register(text, text, text, text, text, text, text, boolean) from public;
grant execute on function public.pre_register(text, text, text, text, text, text, text, boolean) to anon, authenticated;

-- 운영자용: 업종·지역·광고별로 몇 곳이 신청했는지 (SQL Editor 에서 select * from preregister_stats)
create view public.preregister_stats with (security_invoker = true) as
  select industry, region, coalesce(source, '(직접)') as source, count(*) as shops, max(created_at) as last_at
  from public.preregistrations group by 1, 2, 3 order by shops desc;
revoke all on public.preregister_stats from public, anon, authenticated;
