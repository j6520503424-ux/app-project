-- 완료 예정 시각: 사장님이 손님에게 "언제쯤 다 돼요"를 알려 준다.
-- 손님 앱은 이 시각으로 진행 막대를 그리고, 바뀌면 알려 준다.
alter table public.jobs add column if not exists ready_by timestamptz;

grant insert (id, shop_id, customer_phone, item, service, base_price, note, stage, ready_by) on public.jobs to authenticated;
grant update (ready_by) on public.jobs to authenticated;

-- 사장님 앱(로그인 사용자)이 넣는 값만 검사한다. 서버 함수는 함수 주인으로 돌아 건너뛴다.
create or replace function public.jobs_ready_guard() returns trigger
language plpgsql set search_path = '' as $$
begin
  if current_user <> 'authenticated' then return new; end if;
  if new.ready_by is null then return new; end if;
  if tg_op = 'UPDATE' and new.ready_by is not distinct from old.ready_by then return new; end if;
  if tg_op = 'UPDATE' and old.stage >= 3 then
    raise exception '다 끝난 일에는 완료 예정 시간을 바꿀 수 없어요.';
  end if;
  if new.ready_by < now() - interval '1 hour' or new.ready_by > now() + interval '90 days' then
    raise exception '완료 예정 시간은 지금부터 90일 안으로 정해 주세요.';
  end if;
  return new;
end;
$$;
drop trigger if exists jobs_ready_guard on public.jobs;
create trigger jobs_ready_guard before insert or update of ready_by on public.jobs
  for each row execute function public.jobs_ready_guard();
