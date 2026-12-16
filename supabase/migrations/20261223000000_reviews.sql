-- 손님 후기. 앱의 packages/core/src/biz/reviews.ts 와 같은 규칙.
-- · 맡김으로 결제가 끝난 일(payments 있음)에 그 일의 손님만 한 번 쓴다.
-- · 사장님은 후기를 지우거나 고칠 수 없다. 답글(달기·고치기·지우기)과 신고만 한다.
-- · 신고해도 맡김 운영자가 가리기(hidden) 전까지는 그대로 보인다.

create table public.reviews (
  id uuid primary key default gen_random_uuid(),
  shop_id uuid not null references public.shops (id) on delete cascade,
  job_id uuid not null unique references public.jobs (id) on delete cascade,
  customer_id uuid not null references auth.users (id),
  rating smallint not null check (rating between 1 and 5),
  text text not null default '' check (char_length(text) <= 1000),
  photo_paths text[] not null default '{}' check (cardinality(photo_paths) <= 5),
  service text not null,
  created_at timestamptz not null default now(),
  reply text check (reply is null or char_length(reply) between 1 and 300),
  reply_at timestamptz,
  report_reason text check (report_reason is null or char_length(report_reason) <= 100),
  report_at timestamptz,
  report_status text check (report_status in ('pending', 'hidden', 'kept')),
  check ((reply is null) = (reply_at is null)),
  check ((report_reason is null) = (report_status is null))
);
create index reviews_shop_idx on public.reviews (shop_id, created_at desc);
alter table public.reviews enable row level security;

-- 그 일을 맡긴 손님이고, 결제가 끝났는지
create function public.can_review(j uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.jobs jb join public.payments p on p.job_id = jb.id
    where jb.id = j and jb.customer_id = (select auth.uid())
  );
$$;

grant select on public.reviews to authenticated;
grant insert (shop_id, job_id, customer_id, rating, text, photo_paths, service) on public.reviews to authenticated;
-- 사장님이 바꿀 수 있는 칸은 답글과 신고뿐 (report_status 는 운영자만: service_role)
grant update (reply, reply_at, report_reason, report_at) on public.reviews to authenticated;

create policy "후기 보기" on public.reviews for select to authenticated
  using (report_status is distinct from 'hidden' or public.my_shop(shop_id) or customer_id = (select auth.uid()));

create policy "후기 쓰기" on public.reviews for insert to authenticated
  with check (
    customer_id = (select auth.uid())
    and public.can_review(job_id)
    and shop_id = (select jb.shop_id from public.jobs jb where jb.id = job_id)
  );

create policy "답글·신고" on public.reviews for update to authenticated
  using (public.my_shop(shop_id)) with check (public.my_shop(shop_id));

-- 신고는 한 번만, 그리고 신고하면 검토 대기로
create function public.reviews_guard() returns trigger
language plpgsql set search_path = '' as $$
begin
  if old.report_reason is not null and new.report_reason is distinct from old.report_reason then
    raise exception '이미 신고한 후기예요.';
  end if;
  if old.report_reason is null and new.report_reason is not null then
    new.report_status := 'pending';
    new.report_at := now();
  end if;
  if new.reply is distinct from old.reply then
    new.reply_at := case when new.reply is null then null else now() end;
  end if;
  return new;
end;
$$;
create trigger reviews_guard before update on public.reviews
  for each row execute function public.reviews_guard();
