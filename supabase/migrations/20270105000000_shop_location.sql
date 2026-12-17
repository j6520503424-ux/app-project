-- 가게 위치 (손님 앱 '내 주변' · 가까운 순 · 길찾기)
-- 좌표는 서버 함수(geo)만 쓴다: 사장님이 고른 주소를 카카오 로컬 API로 바꿔 넣는다.
-- 앱이 좌표를 직접 쓰지 못하게 해서, 가게가 위치를 꾸며 '가까운 가게'로 보이게 할 수 없다.
-- 손님 위치는 서버로 오지 않는다 (폰 안에서 거리만 계산).

alter table public.shops
  add column lat double precision,
  add column lng double precision,
  add column located_at timestamptz,
  add constraint shops_lat_kr check (lat is null or lat between 33 and 39),
  add constraint shops_lng_kr check (lng is null or lng between 124 and 132),
  add constraint shops_latlng_both check ((lat is null) = (lng is null));

-- 주소가 바뀌면 옛 좌표를 지운다 (서버 함수가 새로 찾을 때까지 '가까운 순'에서 뒤로)
create function public.shops_address_changed() returns trigger
language plpgsql set search_path = '' as $$
begin
  if new.address is distinct from old.address then
    new.lat := null;
    new.lng := null;
    new.located_at := null;
  end if;
  return new;
end;
$$;
create trigger shops_address_changed before update of address on public.shops
  for each row execute function public.shops_address_changed();

-- 운영자 가게 목록에 '위치 있음' 추가 (나머지는 그대로)
create or replace function public.admin_shops(p_q text default '', p_unverified boolean default false) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  q text := lower(trim(coalesce(p_q, '')));
begin
  perform public.admin_guard();
  return coalesce((
    select jsonb_agg(to_jsonb(x) order by x.created_at desc) from (
      select s.id, s.name, s.industry, s.phone, s.address, s.biz_no, s.owner_name, s.created_at, s.closed_at,
             coalesce(st.regulars, 0) as regulars, coalesce(st.reviews, 0) as reviews, public.shop_rate(s.id) as rate,
             a.bank, a.account, a.holder, a.bankbook_path, a.verified_at, (a.shop_id is not null) as has_account,
             (s.lat is not null) as located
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

-- 요약에 '위치 없는 가게' 수 (문 닫은 가게 빼고)
create function public.admin_unlocated() returns integer
language plpgsql stable security definer set search_path = '' as $$
begin
  perform public.admin_guard();
  return (select count(*)::integer from public.shops where lat is null and closed_at is null);
end;
$$;
revoke all on function public.admin_unlocated() from public, anon, authenticated;
grant execute on function public.admin_unlocated() to authenticated;
