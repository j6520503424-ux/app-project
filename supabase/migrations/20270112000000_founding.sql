-- 창립 가게: 업종별 선착순 10곳은 맡김 첫 결제부터 1년 동안 맡김 몫 수수료 0원.
-- 카드 수수료(결제대행 수수료) 3.2%만 받는다. 숫자는 아래 세 함수에서만 바꾼다.
-- 순서: 사전 신청서를 낸 순서대로 업종마다 1호, 2호 … 번호를 받는다 (이미 낸 신청도 낸 순서대로).
-- 가게 등록 때 같은 번호(로그인 번호 또는 가게 대표 번호)면 자동으로 붙는다. 운영자가 관리 페이지에서 빼거나 넣을 수 있다.
-- '그 밖의 업종' 은 업종이 정해지지 않아 자리를 주지 않는다 (운영자가 직접 넣을 수 있다).

create or replace function public.founding_cap() returns integer
language sql immutable set search_path = '' as $$ select 10 $$;
create or replace function public.founding_rate() returns numeric
language sql immutable set search_path = '' as $$ select 0.032::numeric $$;
create or replace function public.founding_years() returns integer
language sql immutable set search_path = '' as $$ select 1 $$;

alter table public.preregistrations
  add column if not exists founding_no smallint check (founding_no between 1 and 99);
create unique index if not exists preregistrations_founding_uq
  on public.preregistrations (industry, founding_no) where founding_no is not null;

alter table public.shops
  add column if not exists founding_no smallint check (founding_no between 1 and 99),
  add column if not exists promo_years smallint not null default 1 check (promo_years between 1 and 10);
-- 사장님 앱은 이 칸을 쓸 수 없다 (insert·update 권한은 정해 둔 칸에만 있다).

-- 업종의 다음 빈 번호 (없으면 null). 같은 업종 동시 신청은 잠가서 번호가 겹치지 않게.
create or replace function public.founding_next(p_industry text) returns smallint
language plpgsql security definer set search_path = '' as $$
declare n smallint;
begin
  perform pg_advisory_xact_lock(hashtext('matgim.founding:' || p_industry));
  select g::smallint into n from generate_series(1, public.founding_cap()) g
   where not exists (select 1 from public.preregistrations where industry = p_industry and founding_no = g)
   order by g limit 1;
  return n;
end;
$$;
revoke all on function public.founding_next(text) from public, anon, authenticated;

-- 신청서: 이전과 같고, 새 신청이면 남은 자리가 있을 때 번호를 준다. 답은 늘 'ok' (남의 신청이 있는지 알 수 없게).
create or replace function public.pre_register(p_shop text, p_industry text, p_region text, p_phone text, p_name text, p_memo text, p_source text, p_agree boolean)
returns text language plpgsql security definer set search_path = '' as $$
declare
  ph text := public.kr_phone(p_phone);
  ind text := left(trim(coalesce(p_industry, '')), 30);
  new_id bigint;
  n smallint;
begin
  if not coalesce(p_agree, false) then raise exception '개인정보 수집·이용에 동의해 주세요.'; end if;
  if ph !~ '^01[016789][0-9]{7,8}$' then raise exception '휴대폰 번호를 확인해 주세요.'; end if;
  if coalesce(trim(p_shop), '') = '' then raise exception '가게 이름을 적어 주세요.'; end if;
  if ind = '' or coalesce(trim(p_region), '') = '' then raise exception '업종과 지역을 골라 주세요.'; end if;
  if public.has_link(p_shop) or public.has_link(p_memo) or public.has_link(p_name) then raise exception '주소(링크)는 넣을 수 없어요.'; end if;
  if (select count(*) from public.preregistrations where updated_at > now() - interval '1 minute') > 120 then
    raise exception '잠시 뒤에 다시 신청해 주세요.';
  end if;
  insert into public.preregistrations (shop_name, industry, region, phone, owner_name, memo, source)
  values (left(trim(p_shop), 40), ind, left(trim(p_region), 30), ph,
          nullif(left(trim(coalesce(p_name, '')), 20), ''), nullif(left(trim(coalesce(p_memo, '')), 300), ''), nullif(left(coalesce(p_source, ''), 40), ''))
  on conflict (phone) do nothing
  returning id into new_id;
  if new_id is null then
    update public.preregistrations set
      memo = left(coalesce(memo || ' / ', '') || '다시 신청: ' || left(trim(p_shop), 40) || ' · ' || ind || ' · ' || left(trim(p_region), 30)
        || coalesce(' · ' || nullif(left(trim(coalesce(p_memo, '')), 300), ''), ''), 300),
      updated_at = now()
    where phone = ph and updated_at < now() - interval '1 minute';
  elsif ind <> '그 밖의 업종' then
    n := public.founding_next(ind);
    if n is not null then update public.preregistrations set founding_no = n where id = new_id; end if;
  end if;
  return 'ok';
end;
$$;
revoke all on function public.pre_register(text, text, text, text, text, text, text, boolean) from public;
grant execute on function public.pre_register(text, text, text, text, text, text, text, boolean) to anon, authenticated;

-- 누리집: 업종별로 몇 자리가 찼는지 (이름·번호는 없음)
create or replace function public.founding_left() returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('cap', public.founding_cap(), 'rate', public.founding_rate(), 'years', public.founding_years(),
    'taken', coalesce((select jsonb_object_agg(industry, n) from (
      select industry, count(*) as n from public.preregistrations where founding_no is not null group by industry) x), '{}'::jsonb));
$$;
revoke all on function public.founding_left() from public;
grant execute on function public.founding_left() to anon, authenticated;

-- 가게를 만들 때: 창립 번호가 있는 신청이면 창립 가게, 아니면 마감 전 신청이면 4.0%
create or replace function public.shops_prereg_promo() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  me text := public.kr_phone((select phone from auth.users where id = new.owner_id));
  shop_ph text := public.kr_phone(new.phone);
  hit record;
begin
  if new.promo_rate is not null then return new; end if;
  select id, founding_no, created_at into hit from public.preregistrations
   where (phone = me or phone = shop_ph)
   order by (founding_no is null), created_at limit 1;
  if hit.id is null then return new; end if;
  if hit.founding_no is not null then
    new.promo_rate := public.founding_rate();
    new.promo_why := '창립 가게';
    new.promo_years := public.founding_years();
    new.founding_no := hit.founding_no;
  elsif hit.created_at < public.prereg_promo_deadline() then
    new.promo_rate := 0.04;
    new.promo_why := '사전 신청 혜택';
  else
    return new;
  end if;
  update public.preregistrations set status = 'joined', updated_at = now() where id = hit.id and status <> 'joined';
  return new;
end;
$$;
revoke all on function public.shops_prereg_promo() from public, anon, authenticated;

-- 혜택이 끝나는 때: 첫 결제 + promo_years 년
create or replace function public.shop_promo_until(p_shop uuid) returns timestamptz
language sql stable security definer set search_path = '' as $$
  select min(p.paid_at) + make_interval(years => (select promo_years from public.shops where id = p_shop))
  from public.payments p join public.jobs j on j.id = p.job_id where j.shop_id = p_shop;
$$;
revoke all on function public.shop_promo_until(uuid) from public, anon, authenticated;

-- 사장님 앱: 내 가게 혜택 (창립 번호와 기간도)
drop function if exists public.shop_promo(uuid);
create function public.shop_promo(p_shop uuid) returns table (rate numeric, until timestamptz, why text, founding_no smallint, years smallint)
language sql stable security definer set search_path = '' as $$
  select s.promo_rate, public.shop_promo_until(s.id), s.promo_why, s.founding_no, s.promo_years
  from public.shops s
  where s.id = p_shop and public.my_shop(p_shop) and s.promo_rate is not null
    and (public.shop_promo_until(s.id) is null or now() < public.shop_promo_until(s.id));
$$;
revoke all on function public.shop_promo(uuid) from public, anon;
grant execute on function public.shop_promo(uuid) to authenticated;

-- ── 관리 페이지 ──
drop function if exists public.admin_preregs(text);
create function public.admin_preregs(p_status text default null) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  perform public.admin_guard();
  return coalesce((
    select jsonb_agg(to_jsonb(x) order by x.created_at desc) from (
      select id, shop_name, industry, region, phone, owner_name, memo, source, status, note, created_at, founding_no
      from public.preregistrations
      where p_status is null or status = p_status
      order by created_at desc limit 500
    ) x
  ), '[]'::jsonb);
end;
$$;
revoke all on function public.admin_preregs(text) from public, anon;
grant execute on function public.admin_preregs(text) to authenticated;

-- 창립 자리 넣기·빼기. 뺀 자리는 비어서 다음 신청(또는 운영자가 넣는 신청)이 받는다.
-- 이미 가게를 만든 신청이면 그 가게 요율도 같이 바꾼다 (이미 된 결제는 그대로).
create or replace function public.admin_set_founding(p_id bigint, p_on boolean) returns smallint
language plpgsql security definer set search_path = '' as $$
declare
  r public.preregistrations%rowtype;
  n smallint;
  sid uuid;
begin
  perform public.admin_guard();
  select * into r from public.preregistrations where id = p_id;
  if r.id is null then raise exception 'not found'; end if;
  select s.id into sid from public.shops s
   where s.closed_at is null and (public.kr_phone(s.phone) = r.phone or public.kr_phone((select phone from auth.users u where u.id = s.owner_id)) = r.phone)
   order by s.created_at limit 1;
  if p_on then
    if r.founding_no is not null then return r.founding_no; end if;
    n := public.founding_next(r.industry);
    if n is null then raise exception '이 업종 창립 자리가 다 찼어요.'; end if;
    update public.preregistrations set founding_no = n, updated_at = now() where id = p_id;
    if sid is not null then
      update public.shops set promo_rate = public.founding_rate(), promo_why = '창립 가게', promo_years = public.founding_years(), founding_no = n where id = sid;
    end if;
  else
    update public.preregistrations set founding_no = null, updated_at = now() where id = p_id;
    if sid is not null then
      update public.shops set founding_no = null, promo_years = 1,
        promo_rate = case when r.created_at < public.prereg_promo_deadline() then 0.04 end,
        promo_why = case when r.created_at < public.prereg_promo_deadline() then '사전 신청 혜택' end
       where id = sid and founding_no is not null;
    end if;
  end if;
  perform public.admin_note('founding', p_id::text, jsonb_build_object('on', p_on, 'no', n));
  return n;
end;
$$;
revoke all on function public.admin_set_founding(bigint, boolean) from public, anon;
grant execute on function public.admin_set_founding(bigint, boolean) to authenticated;

-- ── 이미 들어온 신청: 업종마다 낸 순서대로 번호 (운영자가 '안 함' 으로 둔 신청과 '그 밖의 업종' 은 빼고), 한 번만 ──
with ranked as (
  select id, row_number() over (partition by industry order by created_at, id) as rn
  from public.preregistrations
  where founding_no is null and status <> 'no' and industry <> '그 밖의 업종'
    and not exists (select 1 from public.preregistrations q where q.founding_no is not null)
)
update public.preregistrations p set founding_no = r.rn
  from ranked r where p.id = r.id and r.rn <= public.founding_cap();

-- 그 신청으로 이미 만든 가게도 창립 가게로 (이미 된 결제는 그대로)
update public.shops s set promo_rate = public.founding_rate(), promo_why = '창립 가게', promo_years = public.founding_years(), founding_no = p.founding_no
  from public.preregistrations p
 where s.founding_no is null and p.founding_no is not null
   and (p.phone = public.kr_phone(s.phone) or p.phone = public.kr_phone((select phone from auth.users u where u.id = s.owner_id)));
