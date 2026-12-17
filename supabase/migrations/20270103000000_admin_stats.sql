-- 운영자 현황판: matgim.app 방문 집계 + 플랫폼 숫자(가입·가게·예약·결제·포인트) + 회원 찾기.
--
-- 방문 집계는 개인을 알아볼 수 없게 모은다
--   · 본 페이지, 한 일(봄·신청서 작성 시작·QR 페이지 열림), 광고 표시(?src=), 들어오기 전 사이트(도메인만), 폰/PC
--   · 탭을 닫으면 사라지는 임의 번호(sid)로 같은 사람의 새로고침만 한 번으로 센다. 이름·전화번호·IP·쿠키는 남기지 않는다.
--   · 1년 지난 기록은 매일 지운다.
-- 회원 찾기는 전화번호 전체를 알아야 하고, 찾을 때마다 admin_log 에 남는다.

-- ── 1. 방문 기록 ───────────────────────────────────────────
create table public.site_events (
  id bigint generated always as identity primary key,
  day date not null default (now() at time zone 'Asia/Seoul')::date,
  at timestamptz not null default now(),
  page text not null check (page ~ '^/[a-z0-9/_-]{0,40}$'),
  kind text not null check (kind in ('view', 'form', 'qr')),
  src text not null default '' check (src ~ '^[A-Za-z0-9_.-]{0,40}$'),
  ref text not null default '' check (ref ~ '^[a-z0-9.-]{0,60}$'),
  mobile boolean not null default false,
  sid text not null check (sid ~ '^[a-z0-9]{8,32}$'),
  unique (day, page, kind, sid)
);
create index site_events_day_idx on public.site_events (day);
alter table public.site_events enable row level security;
revoke all on public.site_events from public, anon, authenticated;

-- 사이트가 부른다 (로그인 없이). 이상한 값은 조용히 버리고, 하루 5만 건이 넘으면 더 받지 않는다.
create function public.track_visit(p_page text, p_kind text, p_src text, p_ref text, p_mobile boolean, p_sid text) returns void
language plpgsql security definer set search_path = '' as $$
declare
  d date := (now() at time zone 'Asia/Seoul')::date;
  pg text := lower(left(coalesce(p_page, ''), 41));
  sr text := regexp_replace(coalesce(p_src, ''), '[^A-Za-z0-9_.-]', '', 'g');
  rf text := lower(regexp_replace(coalesce(p_ref, ''), '[^A-Za-z0-9.-]', '', 'g'));
begin
  if p_kind not in ('view', 'form', 'qr') or pg !~ '^/[a-z0-9/_-]{0,40}$' or coalesce(p_sid, '') !~ '^[a-z0-9]{8,32}$' then return; end if;
  if (select count(*) from public.site_events where day = d) >= 50000 then return; end if;
  insert into public.site_events (day, page, kind, src, ref, mobile, sid)
  values (d, pg, p_kind, left(sr, 40), left(rf, 60), coalesce(p_mobile, false), p_sid)
  on conflict do nothing;
end;
$$;
revoke all on function public.track_visit(text, text, text, text, boolean, text) from public, anon, authenticated;
grant execute on function public.track_visit(text, text, text, text, boolean, text) to anon, authenticated;

create function public.site_events_cleanup() returns integer
language sql security definer set search_path = '' as $$
  with x as (delete from public.site_events where day < (now() at time zone 'Asia/Seoul')::date - 365 returning 1) select count(*)::integer from x;
$$;
revoke all on function public.site_events_cleanup() from public, anon, authenticated;

do $$
begin
  if exists (select 1 from pg_extension where extname = 'pg_cron') then
    perform cron.schedule('site-events-cleanup', '40 3 * * *', 'select public.site_events_cleanup()');
  end if;
end;
$$;

-- ── 2. 방문·신청 (운영자) ──────────────────────────────────
create function public.admin_traffic(p_days integer default 30) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  n integer := least(greatest(coalesce(p_days, 30), 1), 365);
  d0 date := (now() at time zone 'Asia/Seoul')::date - (n - 1);
begin
  perform public.admin_guard();
  return jsonb_build_object(
    'days', n,
    'daily', (
      select coalesce(jsonb_agg(jsonb_build_object('day', g.day, 'views', coalesce(v.views, 0), 'forms', coalesce(v.forms, 0),
                                                   'applies', coalesce(a.applies, 0), 'qr', coalesce(v.qr, 0)) order by g.day), '[]'::jsonb)
      from generate_series(d0, d0 + (n - 1), interval '1 day') as g0(t)
      cross join lateral (select g0.t::date as day) g
      left join (select day, count(distinct sid) filter (where kind = 'view' and page = '/') as views,
                        count(*) filter (where kind = 'form') as forms,
                        count(*) filter (where kind = 'qr') as qr
                 from public.site_events where day >= d0 group by day) v on v.day = g.day
      left join (select (created_at at time zone 'Asia/Seoul')::date as day, count(*) as applies
                 from public.preregistrations where created_at >= d0::timestamp at time zone 'Asia/Seoul' group by 1) a on a.day = g.day
    ),
    'bySrc', (
      select coalesce(jsonb_agg(to_jsonb(x) order by x.views desc, x.applies desc), '[]'::jsonb) from (
        select coalesce(nullif(s.src, ''), '(표시 없음)') as src,
               coalesce(sum(s.views), 0)::integer as views, coalesce(sum(s.forms), 0)::integer as forms, coalesce(sum(s.applies), 0)::integer as applies
        from (
          select src, count(distinct sid) filter (where kind = 'view' and page = '/') as views, count(*) filter (where kind = 'form') as forms, 0 as applies
          from public.site_events where day >= d0 group by src
          union all
          select coalesce(source, ''), 0, 0, count(*) from public.preregistrations
          where created_at >= d0::timestamp at time zone 'Asia/Seoul' group by coalesce(source, '')
        ) s group by 1 limit 100
      ) x
    ),
    'byRef', (
      select coalesce(jsonb_agg(to_jsonb(x) order by x.views desc), '[]'::jsonb) from (
        select coalesce(nullif(ref, ''), '(바로 들어옴)') as ref, count(distinct sid)::integer as views
        from public.site_events where day >= d0 and kind = 'view' and page = '/' group by 1 order by 2 desc limit 20
      ) x
    ),
    'mobile', (select count(distinct sid) from public.site_events where day >= d0 and kind = 'view' and page = '/' and mobile),
    'desktop', (select count(distinct sid) from public.site_events where day >= d0 and kind = 'view' and page = '/' and not mobile),
    'pages', (
      select coalesce(jsonb_agg(to_jsonb(x) order by x.views desc), '[]'::jsonb) from (
        select page, count(distinct sid)::integer as views from public.site_events where day >= d0 and kind in ('view', 'qr') group by page order by 2 desc limit 20
      ) x
    )
  );
end;
$$;

-- ── 3. 플랫폼 현황 (운영자) ─────────────────────────────────
create function public.admin_stats(p_days integer default 30) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  n integer := least(greatest(coalesce(p_days, 30), 1), 365);
  d0 date := (now() at time zone 'Asia/Seoul')::date - (n - 1);
  t0 timestamptz := d0::timestamp at time zone 'Asia/Seoul';
begin
  perform public.admin_guard();
  return jsonb_build_object(
    'days', n,
    'users', jsonb_build_object(
      'total', (select count(*) from public.profiles where deleted_at is null and id not in (select user_id from public.admins)),
      'customers', (select count(distinct c.user_id) from public.consents c join public.profiles p on p.id = c.user_id where c.app = 'customer' and p.deleted_at is null),
      'owners', (select count(distinct c.user_id) from public.consents c join public.profiles p on p.id = c.user_id where c.app = 'owner' and p.deleted_at is null),
      'new', (select count(*) from public.profiles where created_at >= t0 and id not in (select user_id from public.admins)),
      'deleted', (select count(*) from public.profiles where deleted_at >= t0)
    ),
    'shops', jsonb_build_object(
      'open', (select count(*) from public.shops where closed_at is null),
      'new', (select count(*) from public.shops where created_at >= t0),
      'byIndustry', (select coalesce(jsonb_object_agg(industry, c), '{}'::jsonb) from (select industry, count(*) as c from public.shops where closed_at is null group by industry) x),
      'withPay', (select count(distinct j.shop_id) from public.payments p join public.jobs j on j.id = p.job_id where p.paid_at >= t0)
    ),
    'bookings', (select coalesce(jsonb_object_agg(status, c), '{}'::jsonb) from (select status, count(*) as c from public.bookings where created_at >= t0 group by status) x),
    'jobs', jsonb_build_object(
      'total', (select count(*) from public.jobs where created_at >= t0),
      'walkIn', (select count(*) from public.jobs where created_at >= t0 and walk_in),
      'done', (select count(*) from public.jobs where created_at >= t0 and stage >= 3)
    ),
    'pay', jsonb_build_object(
      'count', (select count(*) from public.payments where paid_at >= t0),
      'total', (select coalesce(sum(total), 0) from public.payments where paid_at >= t0),
      'refunded', (select coalesce(sum(refunded), 0) from public.payments where paid_at >= t0),
      'fee', (select coalesce(sum(fee), 0) from public.payments where paid_at >= t0),
      'points', (select coalesce(sum(used_points), 0) from public.payments where paid_at >= t0),
      'payers', (select count(distinct j.customer_phone) from public.payments p join public.jobs j on j.id = p.job_id where p.paid_at >= t0),
      'allTotal', (select coalesce(sum(total - refunded), 0) from public.payments),
      'allFee', (select coalesce(sum(fee), 0) from public.payments)
    ),
    'points', jsonb_build_object(
      -- 손님이 지금 쓸 수 있는 포인트 합계 (맡김이 나중에 부담할 수 있는 금액)
      'balance', (select coalesce(sum(b), 0) from (select greatest(sum(amount), 0) as b from public.point_ledger where amount < 0 or available_at <= now() group by user_id) x),
      'pending', (select coalesce(sum(amount), 0) from public.point_ledger where amount > 0 and available_at > now()),
      'issued', (select coalesce(jsonb_object_agg(kind, s), '{}'::jsonb) from (select kind, sum(amount) as s from public.point_ledger where amount > 0 and at >= t0 group by kind) x)
    ),
    'daily', (
      select coalesce(jsonb_agg(jsonb_build_object('day', g.day, 'total', coalesce(p.total, 0), 'count', coalesce(p.cnt, 0), 'fee', coalesce(p.fee, 0),
                                                   'signups', coalesce(u.c, 0), 'jobs', coalesce(j.c, 0)) order by g.day), '[]'::jsonb)
      from (select (d0 + i) as day from generate_series(0, n - 1) i) g
      left join (select (paid_at at time zone 'Asia/Seoul')::date as day, sum(total - refunded) as total, count(*) as cnt, sum(fee) as fee
                 from public.payments where paid_at >= t0 group by 1) p on p.day = g.day
      left join (select (created_at at time zone 'Asia/Seoul')::date as day, count(*) as c from public.profiles where created_at >= t0 and id not in (select user_id from public.admins) group by 1) u on u.day = g.day
      left join (select (created_at at time zone 'Asia/Seoul')::date as day, count(*) as c from public.jobs where created_at >= t0 group by 1) j on j.day = g.day
    ),
    'topShops', (
      select coalesce(jsonb_agg(to_jsonb(x) order by x.total desc), '[]'::jsonb) from (
        select s.name, s.industry, count(*)::integer as count, sum(p.total - p.refunded)::integer as total, sum(p.fee)::integer as fee
        from public.payments p join public.jobs j on j.id = p.job_id join public.shops s on s.id = j.shop_id
        where p.paid_at >= t0 group by s.id, s.name, s.industry order by 4 desc limit 10
      ) x
    )
  );
end;
$$;

-- ── 4. 회원 찾기 (운영자, 전화번호 전체로만) ────────────────
create function public.admin_member(p_phone text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  ph text := regexp_replace(coalesce(p_phone, ''), '\D', '', 'g');
  u record;
  out jsonb;
begin
  perform public.admin_guard();
  if ph !~ '^01[016789][0-9]{7,8}$' then raise exception 'bad phone'; end if;
  perform public.admin_note('member_lookup', left(ph, 3) || '****' || right(ph, 4), '{}'::jsonb);
  select au.id, au.created_at, p.deleted_at into u
  from auth.users au left join public.profiles p on p.id = au.id
  where regexp_replace(coalesce(au.phone, ''), '\D', '', 'g') in ('82' || substr(ph, 2), ph)
  limit 1;
  if u.id is null then
    -- 가입하지 않았어도 가게가 이 번호로 맡은 일이 있을 수 있다
    return jsonb_build_object('found', false,
      'jobs', (select count(*) from public.jobs where customer_phone = ph),
      'prereg', (select to_jsonb(x) from (select shop_name, status, created_at from public.preregistrations where phone = ph) x));
  end if;
  select jsonb_build_object(
    'found', true,
    'id', u.id,
    'joined', u.created_at,
    'deleted', u.deleted_at,
    'apps', (select coalesce(jsonb_agg(distinct app), '[]'::jsonb) from public.consents where user_id = u.id),
    'marketing', (select agreed from public.consents where user_id = u.id and key = 'marketing' order by agreed_at desc limit 1),
    'shop', (select to_jsonb(x) from (select s.id, s.name, s.industry, s.created_at, s.closed_at from public.shops s where s.owner_id = u.id) x),
    'points', public.point_balance(u.id),
    'bookings', (select count(*) from public.bookings where customer_id = u.id),
    'reviews', (select count(*) from public.reviews where customer_id = u.id),
    'paid', (select coalesce(sum(p.total - p.refunded), 0) from public.payments p join public.jobs j on j.id = p.job_id where j.customer_id = u.id),
    'prereg', (select to_jsonb(x) from (select shop_name, status, created_at from public.preregistrations where phone = ph) x),
    'jobs', (select coalesce(jsonb_agg(to_jsonb(x) order by x.created_at desc), '[]'::jsonb) from (
       select j.created_at, s.name as shop, j.service, j.item, j.stage, j.walk_in, p.total as paid, p.refunded,
              (select r.status from public.refunds r where r.job_id = j.id order by r.requested_at desc limit 1) as refund
       from public.jobs j join public.shops s on s.id = j.shop_id left join public.payments p on p.job_id = j.id
       where j.customer_id = u.id order by j.created_at desc limit 20) x)
  ) into out;
  return out;
end;
$$;

do $$
declare
  f regprocedure;
begin
  for f in
    select p.oid::regprocedure from pg_proc p join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public' and p.proname in ('admin_traffic', 'admin_stats', 'admin_member')
  loop
    execute format('revoke all on function %s from public, anon, authenticated', f);
    execute format('grant execute on function %s to authenticated', f);
  end loop;
end;
$$;
