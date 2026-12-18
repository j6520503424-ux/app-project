-- 맡김 DB 어디까지 들어갔는지 확인 (읽기만 해요. 아무것도 바꾸지 않아요)
-- Supabase → SQL Editor 에 붙여 넣고 Run → 맨 위의 ❌ 파일부터 순서대로 실행하세요.
with f(n, file, ok) as (values
  (1,  '1~3 기본 (1-전체 / 2-이어서 / 3-17부터)', to_regclass('public.review_reports') is not null),
  (4,  '4-수수료-카드포함.sql', coalesce(pg_get_functiondef(to_regprocedure('public.shop_rate(uuid)')) like '%0.045%', false)),
  (5,  '5-현장접수.sql',       to_regprocedure('public.drop_walk_in(uuid)') is not null or exists (select 1 from pg_proc p join pg_namespace s on s.oid = p.pronamespace where s.nspname = 'public' and p.proname = 'walk_in')),
  (6,  '6-운영자.sql',         exists (select 1 from pg_proc p join pg_namespace s on s.oid = p.pronamespace where s.nspname = 'public' and p.proname = 'admin_guard')),
  (7,  '7-현황.sql',           to_regclass('public.site_events') is not null),
  (8,  '8-업종별.sql',         exists (select 1 from pg_proc p join pg_namespace s on s.oid = p.pronamespace where s.nspname = 'public' and p.proname = 'admin_industry_stats')),
  (9,  '9-가게위치.sql',       exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'shops' and column_name = 'lat')),
  (10, '10-돈빈틈막기.sql',    exists (select 1 from pg_proc p join pg_namespace s on s.oid = p.pronamespace where s.nspname = 'public' and p.proname = 'jobs_owner_guard')),
  (11, '11-빈틈막기-보안.sql', exists (select 1 from pg_proc p join pg_namespace s on s.oid = p.pronamespace where s.nspname = 'public' and p.proname = 'withdraw_extra')),
  (12, '12-업종별-자리.sql',   exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'shops' and column_name = 'booking_seats')),
  (13, '13-견적.sql',          to_regclass('public.quotes') is not null and exists (select 1 from pg_proc p join pg_namespace s on s.oid = p.pronamespace where s.nspname = 'public' and p.proname = 'delete_account_core')),
  (14, '14-완료예정.sql',      exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'jobs' and column_name = 'ready_by')),
  (15, '15-사전신청혜택.sql',  exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'shops' and column_name = 'promo_rate')),
  (16, '16-창립가게.sql',      exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'preregistrations' and column_name = 'founding_no'))
)
select n as 순서, file as 파일,
  case when ok then '✅ 됨'
       when n = 13 and to_regclass('public.quotes') is not null then '⚠️ 앞부분만 됨 (이 화면 캡처해서 보내 주세요)'
       when n = (select min(n) from f where not ok) then '❌ 안 됨 ← 여기부터 실행'
       else '❌ 안 됨' end as 상태
from f order by n;
