-- 운영자 현황판: 업종별 가게 수와 결제 (기간 안, 환불 뺀 금액)
create function public.admin_industry_stats(p_days integer default 30) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  n integer := least(greatest(coalesce(p_days, 30), 1), 365);
  t0 timestamptz := (((now() at time zone 'Asia/Seoul')::date - (n - 1))::timestamp at time zone 'Asia/Seoul');
begin
  perform public.admin_guard();
  return (
    select coalesce(jsonb_agg(to_jsonb(x) order by x.total desc, x.shops desc), '[]'::jsonb) from (
      select s.industry,
             (count(distinct s.id) filter (where s.closed_at is null))::integer as shops,
             count(p.job_id)::integer as count,
             coalesce(sum(p.total - p.refunded), 0)::integer as total
      from public.shops s
      left join public.jobs j on j.shop_id = s.id
      left join public.payments p on p.job_id = j.id and p.paid_at >= t0
      group by s.industry
      having count(distinct s.id) filter (where s.closed_at is null) > 0 or count(p.job_id) > 0
    ) x
  );
end;
$$;

revoke all on function public.admin_industry_stats(integer) from public, anon, authenticated;
grant execute on function public.admin_industry_stats(integer) to authenticated;
