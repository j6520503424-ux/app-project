-- 맡김: 가게에 문의 더하기 (17-가게문의 다음)
--
-- 1. 사진 보내기: chat-photos/<보낸 사람 id>/<파일>. 대화한 두 쪽만 본다. 사진만 보내도 된다(글 없이).
-- 2. 안 읽은 글 수: 대화마다 손님·가게 쪽 안 읽은 글 수 (목록에 숫자로). 읽으면 0.
-- 3. 읽음 표시는 앱이 customer_read_at · owner_read_at 으로 계산한다 (내 글 옆 '1' 이 상대가 읽으면 사라진다).
-- 4. 탈퇴: 그 손님 대화의 사진 파일도 지운다.

alter table public.chats add column customer_unread integer not null default 0;
alter table public.chats add column owner_unread integer not null default 0;

alter table public.chat_messages add column photo text check (photo is null or char_length(photo) <= 200);
alter table public.chat_messages drop constraint chat_messages_body_check;
alter table public.chat_messages add constraint chat_messages_body_check
  check (char_length(body) <= 500 and (char_length(body) >= 1 or photo is not null));

insert into storage.buckets (id, name, public) values ('chat-photos', 'chat-photos', false) on conflict (id) do nothing;
create policy "문의 사진 올리기" on storage.objects for insert to authenticated
  with check (bucket_id = 'chat-photos' and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy "문의 사진 보기" on storage.objects for select to authenticated
  using (bucket_id = 'chat-photos' and (
    (storage.foldername(name))[1] = (select auth.uid())::text
    or exists (select 1 from public.chat_messages m join public.chats c on c.id = m.chat_id
               where m.photo = name and (c.customer_id = (select auth.uid()) or public.my_shop(c.shop_id)))
  ));

-- 보낼 글·사진 다듬기: (글, 사진) → 글. 사진만이면 글은 ''.
create function public.chat_body(p_body text, p_photo text) returns text
language plpgsql stable set search_path = '' as $$
declare
  me uuid := auth.uid();
begin
  if p_photo is not null then
    if p_photo not like me::text || '/%' or p_photo like '%..%' or char_length(p_photo) > 200 then
      raise exception '사진을 다시 올려 주세요.';
    end if;
    if btrim(coalesce(p_body, '')) = '' then return ''; end if;
  end if;
  return public.chat_clean(p_body);
end;
$$;

drop function public.chat_send(uuid, text);
drop function public.chat_reply(uuid, text);

-- ── 손님: 가게에 보내기 (처음이면 대화방이 생긴다) ─────────────────
create function public.chat_send(p_shop uuid, p_body text, p_photo text default null) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  me uuid := auth.uid();
  s public.shops;
  c public.chats;
  ph text;
  b text;
  shown text;
begin
  if me is null then raise exception '로그인이 필요해요.'; end if;
  select * into s from public.shops where id = p_shop;
  if not found or s.closed_at is not null then raise exception '지금은 이 가게에 문의할 수 없어요.'; end if;
  if s.owner_id = me then raise exception '내 가게에는 문의할 수 없어요.'; end if;
  select public.kr_phone(phone) into ph from auth.users where id = me;
  if coalesce(ph, '') = '' then raise exception '휴대폰 번호 인증 뒤에 문의할 수 있어요.'; end if;
  b := public.chat_body(p_body, p_photo);
  perform pg_advisory_xact_lock(hashtext('matgim.chat:' || me::text));
  if (select count(*) from public.chat_messages m join public.chats k on k.id = m.chat_id
      where k.customer_id = me and m.sender = 'customer' and m.created_at > now() - interval '1 hour') >= 30 then
    raise exception '잠시 뒤에 다시 보내 주세요.';
  end if;
  if p_photo is not null and (select count(*) from public.chat_messages m join public.chats k on k.id = m.chat_id
      where k.customer_id = me and m.sender = 'customer' and m.photo is not null and m.created_at > now() - interval '1 hour') >= 20 then
    raise exception '사진은 한 시간에 20장까지 보낼 수 있어요.';
  end if;
  select * into c from public.chats where shop_id = p_shop and customer_id = me for update;
  if not found then
    if (select count(*) from public.chats k where k.customer_id = me and k.created_at > now() - interval '24 hours') >= 10 then
      raise exception '오늘은 새 가게에 더 문의할 수 없어요. 내일 다시 해 주세요.';
    end if;
    insert into public.chats (shop_id, customer_id, who) values (p_shop, me, '손님 ·' || right(ph, 4)) returning * into c;
  end if;
  if c.blocked_by = 'owner' then raise exception '이 가게와는 대화할 수 없어요.'; end if;
  if c.blocked_by = 'customer' then raise exception '내가 막은 대화예요. 차단을 풀고 보내 주세요.'; end if;
  insert into public.chat_messages (chat_id, sender, body, photo) values (c.id, 'customer', b, p_photo);
  shown := case when b = '' then '사진을 보냈어요' else public.chat_preview(b) end;
  if c.owner_pinged_at is null or c.owner_pinged_at < c.owner_read_at then
    perform public.enqueue(s.phone, 'chat_owner', '[맡김] 손님 문의가 왔어요: "' || public.chat_preview(left(shown, 30)) || '". 맡김 사장님 앱 문의함에서 답해 주세요.',
      jsonb_build_object('shop', s.name, 'title', public.chat_preview(left(shown, 30))));
    update public.chats set owner_pinged_at = now() where id = c.id;
  end if;
  update public.chats set last_at = now(), last_text = shown, last_from = 'customer', customer_read_at = now(),
    customer_unread = 0, owner_unread = owner_unread + 1 where id = c.id;
  return c.id;
end;
$$;

-- ── 가게: 답하기 ───────────────────────────────────────────
create function public.chat_reply(p_chat uuid, p_body text, p_photo text default null) returns void
language plpgsql security definer set search_path = '' as $$
declare
  c public.chats;
  s public.shops;
  ph text;
  b text;
  shown text;
begin
  select * into c from public.chats where id = p_chat for update;
  if not found or not public.my_shop(c.shop_id) then raise exception '문의를 찾지 못했어요.'; end if;
  select * into s from public.shops where id = c.shop_id;
  if s.closed_at is not null then raise exception '문을 닫은 가게예요.'; end if;
  if c.customer_id is null then raise exception '탈퇴한 손님이에요.'; end if;
  if c.blocked_by = 'customer' then raise exception '손님이 대화를 막았어요.'; end if;
  if c.blocked_by = 'owner' then raise exception '내가 막은 대화예요. 차단을 풀고 보내 주세요.'; end if;
  b := public.chat_body(p_body, p_photo);
  perform pg_advisory_xact_lock(hashtext('matgim.chat.shop:' || c.shop_id::text));
  if (select count(*) from public.chat_messages m join public.chats k on k.id = m.chat_id
      where k.shop_id = c.shop_id and m.sender = 'owner' and m.created_at > now() - interval '1 hour') >= 200 then
    raise exception '잠시 뒤에 다시 보내 주세요.';
  end if;
  insert into public.chat_messages (chat_id, sender, body, photo) values (c.id, 'owner', b, p_photo);
  shown := case when b = '' then '사진을 보냈어요' else public.chat_preview(b) end;
  if c.customer_pinged_at is null or c.customer_pinged_at < c.customer_read_at then
    select public.kr_phone(phone) into ph from auth.users where id = c.customer_id;
    perform public.enqueue(ph, 'chat_customer', '[맡김] ' || s.name || '에서 문의에 답했어요. 맡김 앱에서 확인해 주세요.',
      jsonb_build_object('shop', s.name));
    update public.chats set customer_pinged_at = now() where id = c.id;
  end if;
  update public.chats set last_at = now(), last_text = shown, last_from = 'owner', owner_read_at = now(),
    owner_unread = 0, customer_unread = customer_unread + 1 where id = c.id;
end;
$$;

-- ── 읽음 (내 쪽): 안 읽은 수도 0 ─────────────────────────────
create or replace function public.chat_read(p_chat uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare
  c public.chats;
begin
  select * into c from public.chats where id = p_chat;
  if not found then raise exception '문의를 찾지 못했어요.'; end if;
  if c.customer_id = auth.uid() then
    update public.chats set customer_read_at = now(), customer_unread = 0 where id = p_chat;
  elsif public.my_shop(c.shop_id) then
    update public.chats set owner_read_at = now(), owner_unread = 0 where id = p_chat;
  else
    raise exception '문의를 찾지 못했어요.';
  end if;
end;
$$;

revoke all on function public.chat_body(text, text) from public, anon;
revoke all on function public.chat_send(uuid, text, text) from public, anon;
revoke all on function public.chat_reply(uuid, text, text) from public, anon;
grant execute on function public.chat_send(uuid, text, text) to authenticated;
grant execute on function public.chat_reply(uuid, text, text) to authenticated;

-- 운영자 신고 화면: 사진 경로도 보이게
create or replace function public.admin_chat_reports() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  perform public.admin_guard();
  return coalesce((
    select jsonb_agg(to_jsonb(x) order by x.first_at) from (
      select c.id as chat_id, s.name as shop, c.who, c.blocked_by,
        min(r.created_at) as first_at,
        string_agg(case r.reporter when 'customer' then '손님: ' else '가게: ' end || r.reason, ' / ') as reasons,
        (select jsonb_agg(jsonb_build_object('from', m.sender, 'body', case when m.photo is not null then '[사진] ' else '' end || m.body, 'at', m.created_at) order by m.id)
           from (select * from public.chat_messages mm where mm.chat_id = c.id order by mm.id desc limit 30) m) as messages
      from public.chat_reports r
      join public.chats c on c.id = r.chat_id
      join public.shops s on s.id = c.shop_id
      where r.status = 'pending'
      group by c.id, s.name, c.who, c.blocked_by
      limit 200
    ) x
  ), '[]'::jsonb);
end;
$$;

-- ── 탈퇴: 그 손님 대화의 사진 파일도 지운다 ──────────────────
-- 지금 delete_account(견적 정리 덧붙인 것)는 이름만 바꿔 두고, 앞에서 사진 목록을 모은다
-- (안쪽에서 profiles.deleted_at 이 채워지면 대화가 지워지므로 그 전에 모은다).
alter function public.delete_account(uuid) rename to delete_account_quotes;
revoke all on function public.delete_account_quotes(uuid) from public, anon, authenticated, service_role;

create function public.delete_account(p_uid uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  res jsonb;
  cfiles jsonb;
begin
  select coalesce(jsonb_agg(jsonb_build_object('bucket', 'chat-photos', 'path', m.photo)), '[]'::jsonb) into cfiles
    from public.chat_messages m join public.chats c on c.id = m.chat_id
    where c.customer_id = p_uid and m.photo is not null;
  res := public.delete_account_quotes(p_uid);
  return jsonb_set(res, '{files}', coalesce(res->'files', '[]'::jsonb) || cfiles);
end;
$$;
revoke all on function public.delete_account(uuid) from public, anon, authenticated;
grant execute on function public.delete_account(uuid) to service_role;
