-- 사전 신청 혜택: 2027-01-18(한국 시간)까지 입점을 미리 신청한 가게는
-- 맡김에서 첫 결제를 받은 날부터 1년 동안 수수료 4.0% (카드 수수료 포함, 기본 5.0%).
-- 등급 요율이 더 낮으면 그쪽을 쓴다. 이미 결제된 건은 결제할 때 기록된 요율 그대로다.

alter table public.shops
  add column if not exists promo_rate numeric(5,4) check (promo_rate is null or promo_rate between 0.03 and 0.05),
  add column if not exists promo_why text check (char_length(promo_why) <= 60);
-- 사장님 앱은 이 칸을 쓸 수 없다 (insert·update 권한은 정해 둔 칸에만 있다).

create or replace function public.prereg_promo_deadline() returns timestamptz
language sql immutable set search_path = '' as $$ select timestamptz '2027-01-19 00:00:00+09' $$;

-- 가게를 만들 때: 로그인 번호나 가게 번호로 마감 전에 사전 신청한 기록이 있으면 혜택을 붙인다.
create or replace function public.shops_prereg_promo() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  me text := public.kr_phone((select phone from auth.users where id = new.owner_id));
  shop_ph text := public.kr_phone(new.phone);
  hit bigint;
begin
  if new.promo_rate is not null then return new; end if;
  select id into hit from public.preregistrations
   where (phone = me or phone = shop_ph) and created_at < public.prereg_promo_deadline()
   order by created_at limit 1;
  if hit is not null then
    new.promo_rate := 0.04;
    new.promo_why := '사전 신청 혜택';
    update public.preregistrations set status = 'joined', updated_at = now() where id = hit and status <> 'joined';
  end if;
  return new;
end;
$$;
revoke all on function public.shops_prereg_promo() from public, anon, authenticated;
drop trigger if exists shops_prereg_promo on public.shops;
create trigger shops_prereg_promo before insert on public.shops
  for each row execute function public.shops_prereg_promo();

-- 혜택이 끝나는 때: 첫 결제 + 1년 (아직 결제가 없으면 null = 첫 결제부터 시작)
create or replace function public.shop_promo_until(p_shop uuid) returns timestamptz
language sql stable security definer set search_path = '' as $$
  select min(p.paid_at) + interval '1 year' from public.payments p join public.jobs j on j.id = p.job_id where j.shop_id = p_shop;
$$;
revoke all on function public.shop_promo_until(uuid) from public, anon, authenticated;

create or replace function public.shop_rate(p_shop uuid) returns numeric
language plpgsql stable security definer set search_path = '' as $$
declare
  base numeric;
  pr numeric;
  until timestamptz;
begin
  select case when s.regulars >= 30 and s.reviews >= 20 then 0.04 when s.regulars >= 10 then 0.045 else 0.05 end
    into base from public.shop_stats(p_shop) s;
  select promo_rate into pr from public.shops where id = p_shop;
  if pr is not null and pr < base then
    until := public.shop_promo_until(p_shop);
    if until is null or now() < until then return pr; end if;
  end if;
  return base;
end;
$$;
revoke all on function public.shop_rate(uuid) from public, anon, authenticated;

-- 사장님 앱: 내 가게 혜택 (요율 · 끝나는 때, 끝났거나 없으면 빈 줄)
create or replace function public.shop_promo(p_shop uuid) returns table (rate numeric, until timestamptz, why text)
language sql stable security definer set search_path = '' as $$
  select s.promo_rate, public.shop_promo_until(s.id), s.promo_why
  from public.shops s
  where s.id = p_shop and public.my_shop(p_shop) and s.promo_rate is not null
    and (public.shop_promo_until(s.id) is null or now() < public.shop_promo_until(s.id));
$$;
revoke all on function public.shop_promo(uuid) from public, anon;
grant execute on function public.shop_promo(uuid) to authenticated;

-- 이 파일을 넣기 전에 이미 가게를 만든 사전 신청 사장님에게도 붙인다 (한 번만)
update public.shops s set promo_rate = 0.04, promo_why = '사전 신청 혜택'
 where s.promo_rate is null and exists (
   select 1 from public.preregistrations p
    where p.created_at < public.prereg_promo_deadline()
      and (p.phone = public.kr_phone(s.phone) or p.phone = public.kr_phone((select phone from auth.users u where u.id = s.owner_id))));
