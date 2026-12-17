-- 손님 쪽 후기 신고·차단·금칙어 (앱스토어 가이드라인 1.2: 사용자가 올리는 글에는 신고·차단·걸러내기가 있어야 한다)
-- · 손님은 남의 후기(사장님 답글 포함)를 신고할 수 있다. 신고한 후기는 그 손님에게 바로 안 보인다.
--   맡김 운영자가 보고 규칙에 어긋나면 모두에게 가린다 (decide_review_report).
-- · 손님은 후기를 쓴 사람을 차단할 수 있다. 차단한 사람의 후기는 그 손님에게 안 보인다. 내 정보에서 풀 수 있다.
-- · 욕설 같은 금칙어가 든 후기·답글은 올라가지 않는다.
-- · 가게 주인과 후기를 쓴 본인에게는 지금처럼 다 보인다.

-- 1. 후기 쓴 사람 표시용 번호 끝 4자리. 다른 손님의 번호는 앱에 보내지 않으므로 따로 둔다.
alter table public.reviews add column author_tail text not null default '' check (author_tail ~ '^[0-9]{0,4}$');
update public.reviews r set author_tail = right(regexp_replace(coalesce(j.customer_phone, ''), '\D', '', 'g'), 4)
  from public.jobs j where j.id = r.job_id;

create function public.reviews_author_tail() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  new.author_tail := coalesce((select right(regexp_replace(j.customer_phone, '\D', '', 'g'), 4) from public.jobs j where j.id = new.job_id), '');
  return new;
end;
$$;
revoke all on function public.reviews_author_tail() from public, anon, authenticated;
create trigger reviews_author_tail before insert on public.reviews
  for each row execute function public.reviews_author_tail();

-- 2. 금칙어. 앱의 packages/core/src/biz/words.ts 와 같은 목록 (띄어쓰기·기호·숫자를 끼워도 걸린다)
create function public.has_banned_words(t text) returns boolean
language sql immutable set search_path = '' as $$
  select regexp_replace(replace(lower(coalesce(t, '')), '시발점', ''), '[[:space:][:punct:]0-9]', '', 'g')
    ~ '(씨발|씨바|시발|ㅅㅂ|ㅆㅂ|병신|ㅂㅅ|개새끼|개새기|개색기|좆|지랄|니미|느금|엠창|썅|미친년|미친놈|개년|창녀|걸레년)';
$$;

create function public.reviews_words() returns trigger
language plpgsql set search_path = '' as $$
begin
  if tg_op = 'INSERT' and public.has_banned_words(new.text) then
    raise exception '쓸 수 없는 말이 들어 있어요. 고쳐서 다시 올려 주세요.';
  end if;
  if tg_op = 'UPDATE' and new.reply is distinct from old.reply and public.has_banned_words(new.reply) then
    raise exception '쓸 수 없는 말이 들어 있어요. 고쳐서 다시 올려 주세요.';
  end if;
  return new;
end;
$$;
create trigger reviews_words before insert or update on public.reviews
  for each row execute function public.reviews_words();

-- 3. 손님 신고 (한 사람이 한 후기에 한 번)
create table public.review_reports (
  id uuid primary key default gen_random_uuid(),
  review_id uuid not null references public.reviews (id) on delete cascade,
  reporter_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  reason text not null check (char_length(reason) between 1 and 100),
  created_at timestamptz not null default now(),
  status text not null default 'pending' check (status in ('pending', 'hidden', 'kept')),
  decided_at timestamptz,
  unique (review_id, reporter_id)
);
create index review_reports_pending_idx on public.review_reports (created_at) where status = 'pending';
alter table public.review_reports enable row level security;
grant select, insert (review_id, reason) on public.review_reports to authenticated;
create policy "내 신고 보기" on public.review_reports for select to authenticated
  using (reporter_id = (select auth.uid()));
create policy "후기 신고" on public.review_reports for insert to authenticated
  with check (
    reporter_id = (select auth.uid())
    and exists (select 1 from public.reviews r where r.id = review_id and r.customer_id <> (select auth.uid()))
  );

-- 4. 차단 (후기를 쓴 사람만 차단할 수 있다. label 은 목록에 보일 이름: "1234님")
create table public.user_blocks (
  blocker_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  blocked_id uuid not null references auth.users (id) on delete cascade,
  label text not null default '' check (char_length(label) <= 40),
  created_at timestamptz not null default now(),
  primary key (blocker_id, blocked_id),
  check (blocker_id <> blocked_id)
);
alter table public.user_blocks enable row level security;
grant select, insert (blocked_id, label), delete on public.user_blocks to authenticated;
create policy "내 차단 보기" on public.user_blocks for select to authenticated
  using (blocker_id = (select auth.uid()));
create policy "차단하기" on public.user_blocks for insert to authenticated
  with check (
    blocker_id = (select auth.uid())
    and exists (select 1 from public.reviews r where r.customer_id = blocked_id)
  );
create policy "차단 풀기" on public.user_blocks for delete to authenticated
  using (blocker_id = (select auth.uid()));

-- 5. 후기 보기: 내가 신고한 후기와 내가 차단한 사람의 후기는 나에게 안 보인다
create function public.review_hidden_for_me(p_review uuid, p_author uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.review_reports x where x.review_id = p_review and x.reporter_id = (select auth.uid()))
      or exists (select 1 from public.user_blocks b where b.blocker_id = (select auth.uid()) and b.blocked_id = p_author);
$$;
revoke all on function public.review_hidden_for_me(uuid, uuid) from public, anon;
grant execute on function public.review_hidden_for_me(uuid, uuid) to authenticated;

drop policy "후기 보기" on public.reviews;
create policy "후기 보기" on public.reviews for select to authenticated
  using (
    (report_status is distinct from 'hidden' and not public.review_hidden_for_me(id, customer_id))
    or public.my_shop(shop_id)
    or customer_id = (select auth.uid())
  );

-- 6. 운영자: 신고 처리. p_hide = true 면 모두에게 가리고(가게 등급 계산에서도 빠짐), false 면 그대로 둔다.
--    SQL Editor 에서: select * from public.review_report_queue;  →  select public.decide_review_report('<후기 id>', true);
create function public.decide_review_report(p_review uuid, p_hide boolean) returns void
language plpgsql security definer set search_path = '' as $$
declare
  why text;
begin
  select reason into why from public.review_reports where review_id = p_review and status = 'pending' order by created_at limit 1;
  if p_hide then
    -- reviews_guard 가 신고 이유를 처음 넣으면 'pending' 으로 두므로, 이유를 넣은 뒤 따로 가린다
    update public.reviews set report_reason = coalesce(report_reason, left('손님 신고: ' || coalesce(why, '규칙 위반'), 100)) where id = p_review;
    update public.reviews set report_status = 'hidden' where id = p_review;
  elsif exists (select 1 from public.reviews where id = p_review and report_status = 'pending') then
    update public.reviews set report_status = 'kept' where id = p_review;
  end if;
  update public.review_reports set status = case when p_hide then 'hidden' else 'kept' end, decided_at = now()
    where review_id = p_review and status = 'pending';
end;
$$;
revoke all on function public.decide_review_report(uuid, boolean) from public, anon, authenticated;
grant execute on function public.decide_review_report(uuid, boolean) to service_role;

-- 운영자가 볼 대기 목록 (손님 신고 + 사장님 신고). 앱 사용자는 못 본다.
create view public.review_report_queue as
  select r.id as review_id, s.name as shop, r.rating, r.text, r.reply,
         r.report_reason as owner_report, r.report_status as owner_report_status,
         (select count(*) from public.review_reports x where x.review_id = r.id and x.status = 'pending') as customer_reports,
         (select string_agg(distinct x.reason, ' / ') from public.review_reports x where x.review_id = r.id and x.status = 'pending') as reasons,
         least((select min(x.created_at) from public.review_reports x where x.review_id = r.id and x.status = 'pending'),
               case when r.report_status = 'pending' then r.report_at end) as first_report_at
  from public.reviews r join public.shops s on s.id = r.shop_id
  where r.report_status = 'pending'
     or exists (select 1 from public.review_reports x where x.review_id = r.id and x.status = 'pending')
  order by first_report_at;
revoke all on public.review_report_queue from public, anon, authenticated;
grant select on public.review_report_queue to service_role;

-- 7. 탈퇴하면 그 사람의 신고·차단 기록도 지운다 (delete_account 가 profiles.deleted_at 을 채울 때)
create function public.profiles_deleted_cleanup() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  delete from public.review_reports where reporter_id = new.id;
  delete from public.user_blocks where blocker_id = new.id or blocked_id = new.id;
  return new;
end;
$$;
revoke all on function public.profiles_deleted_cleanup() from public, anon, authenticated;
create trigger profiles_deleted_cleanup after update of deleted_at on public.profiles
  for each row when (old.deleted_at is null and new.deleted_at is not null)
  execute function public.profiles_deleted_cleanup();
