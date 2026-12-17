-- 수수료를 카드 결제 수수료(결제대행사) 포함으로 바꾼다.
-- 기본 5.0% → 실버 4.5% (단골 10명) → 골드 4.0% (단골 30명 + 후기 20개)
-- 가게는 이 수수료만 내고, 카드 수수료는 맡김이 이 안에서 낸다 (카드 요율이 낮을 때 남는 차액은 맡김 몫).
-- 이미 결제된 건은 결제할 때 기록된 수수료율(payments.rate) 그대로 둔다.
create or replace function public.shop_rate(p_shop uuid) returns numeric
language sql stable security definer set search_path = '' as $$
  select case when s.regulars >= 30 and s.reviews >= 20 then 0.04 when s.regulars >= 10 then 0.045 else 0.05 end
  from public.shop_stats(p_shop) s;
$$;
revoke all on function public.shop_rate(uuid) from public, anon, authenticated;
