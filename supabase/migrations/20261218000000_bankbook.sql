-- 통장 사본. 파일은 비공개 저장소(owner-docs)에 사장님 id 폴더로 올리고, 여기엔 경로만 둔다.
-- 예: owner-docs/<사장님 user id>/bankbook-<시각>.jpg

alter table public.shop_payout_accounts add column bankbook_path text;
grant update (bankbook_path) on public.shop_payout_accounts to authenticated;

insert into storage.buckets (id, name, public)
values ('owner-docs', 'owner-docs', false)
on conflict (id) do nothing;

create policy "내 서류 올리기" on storage.objects for insert to authenticated
  with check (bucket_id = 'owner-docs' and (storage.foldername(name))[1] = (select auth.uid())::text);

create policy "내 서류 바꾸기" on storage.objects for update to authenticated
  using (bucket_id = 'owner-docs' and (storage.foldername(name))[1] = (select auth.uid())::text);

create policy "내 서류 보기" on storage.objects for select to authenticated
  using (bucket_id = 'owner-docs' and (storage.foldername(name))[1] = (select auth.uid())::text);
