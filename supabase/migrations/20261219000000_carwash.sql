-- 업종에 세차장(carwash) 추가
alter table public.shops drop constraint if exists shops_industry_check;
alter table public.shops add constraint shops_industry_check
  check (industry in ('pet','car','carwash','wash','phone','home','move','clean','fix'));
