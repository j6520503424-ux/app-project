-- 맡기고 기다리는 업종 23개로 확대
alter table public.shops drop constraint if exists shops_industry_check;
alter table public.shops add constraint shops_industry_check
  check (industry in ('pet','pethotel','car','carwash','body','tint','moto','bike','wash','shoe','bag','watch','glasses','phone','pc','fix','inst','home','clean','aircon','plumb','furniture','move'));
