-- 맡김: 가게에 문의 (손님 ↔ 가게 1:1 대화)
--
-- 손님: 가게 화면에서 "가게에 문의" → 글을 보내면 그 가게와 나의 대화방이 생긴다 (가게마다 하나).
-- 가게: 사장님 앱(폰·PC) 문의함에서 답한다.
-- 글만 (500자). 주소(링크)·금칙어는 막는다. 사진은 나중에.
-- 알림: 상대가 안 읽은 글이 처음 생길 때만 한 번 (계속 보내도 읽기 전까지는 다시 안 간다 → 문자값 아끼기).
-- 차단: 손님·가게 누구나 대화를 막을 수 있다 (막은 쪽만 풀 수 있다). 신고는 맡김 운영자가 본다.
-- 가게는 손님 번호를 보지 않는다: '손님 ·1234'(끝 네 자리)로만 보인다.
-- 쓰기는 모두 아래 함수로만 (테이블에 직접 넣거나 고치지 못한다).

create table public.chats (
  id uuid primary key default gen_random_uuid(),
  shop_id uuid not null references public.shops (id) on delete cascade,
  customer_id uuid references auth.users (id) on delete set null,
  who text not null default '손님' check (char_length(who) <= 20),
  last_at timestamptz not null default now(),
  last_text text not null default '' check (char_length(last_text) <= 80),
  last_from text check (last_from in ('customer', 'owner')),
  customer_read_at timestamptz not null default now(),
  owner_read_at timestamptz not null default '-infinity',
  customer_pinged_at timestamptz,
  owner_pinged_at timestamptz,
  blocked_by text check (blocked_by in ('customer', 'owner')),
  created_at timestamptz not null default now(),
  unique (shop_id, customer_id)
);
create index chats_shop_idx on public.chats (shop_id, last_at desc);
create index chats_customer_idx on public.chats (customer_id, last_at desc);
alter table public.chats enable row level security;
create policy "내 문의" on public.chats for select to authenticated
  using (customer_id = (select auth.uid()) or public.my_shop(shop_id));
grant select on public.chats to authenticated;

create table public.chat_messages (
  id bigint generated always as identity primary key,
  chat_id uuid not null references public.chats (id) on delete cascade,
  sender text not null check (sender in ('customer', 'owner')),
  body text not null check (char_length(body) between 1 and 500),
  created_at timestamptz not null default now()
);
create index chat_messages_chat_idx on public.chat_messages (chat_id, id);
alter table public.chat_messages enable row level security;
create policy "내 문의 글" on public.chat_messages for select to authenticated
  using (exists (select 1 from public.chats c where c.id = chat_id and (c.customer_id = (select auth.uid()) or public.my_shop(c.shop_id))));
grant select on public.chat_messages to authenticated;

create table public.chat_reports (
  id bigint generated always as identity primary key,
  chat_id uuid not null references public.chats (id) on delete cascade,
  reporter text not null check (reporter in ('customer', 'owner')),
  reason text not null default '' check (char_length(reason) <= 100),
  status text not null default 'pending' check (status in ('pending', 'done')),
  created_at timestamptz not null default now(),
  unique (chat_id, reporter)
);
alter table public.chat_reports enable row level security;  -- 운영자 함수로만 본다

-- 보낸 글 다듬기·검사 (두 쪽 같은 규칙)
create function public.chat_clean(p_body text) returns text
language plpgsql immutable set search_path = '' as $$
declare
  b text := btrim(regexp_replace(coalesce(p_body, ''), '\n{3,}', E'\n\n', 'g'));
begin
  if b = '' then raise exception '보낼 글을 적어 주세요.'; end if;
  if char_length(b) > 500 then raise exception '한 번에 500자까지 보낼 수 있어요.'; end if;
  if public.has_link(b) then raise exception '문의에는 주소(링크)를 넣을 수 없어요.'; end if;
  if public.has_banned_words(b) then raise exception '쓸 수 없는 말이 들어 있어요. 고쳐서 다시 보내 주세요.'; end if;
  return b;
end;
$$;

create function public.chat_preview(b text) returns text
language sql immutable set search_path = '' as $$
  select case when char_length(x) > 60 then left(x, 59) || '…' else x end from (select regexp_replace(b, '\s+', ' ', 'g') as x) t;
$$;

-- ── 손님: 가게에 보내기 (처음이면 대화방이 생긴다) ─────────────────
create function public.chat_send(p_shop uuid, p_body text) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  me uuid := auth.uid();
  s public.shops;
  c public.chats;
  ph text;
  b text;
begin
  if me is null then raise exception '로그인이 필요해요.'; end if;
  select * into s from public.shops where id = p_shop;
  if not found or s.closed_at is not null then raise exception '지금은 이 가게에 문의할 수 없어요.'; end if;
  if s.owner_id = me then raise exception '내 가게에는 문의할 수 없어요.'; end if;
  select public.kr_phone(phone) into ph from auth.users where id = me;
  if coalesce(ph, '') = '' then raise exception '휴대폰 번호 인증 뒤에 문의할 수 있어요.'; end if;
  b := public.chat_clean(p_body);
  perform pg_advisory_xact_lock(hashtext('matgim.chat:' || me::text));
  if (select count(*) from public.chat_messages m join public.chats k on k.id = m.chat_id
      where k.customer_id = me and m.sender = 'customer' and m.created_at > now() - interval '1 hour') >= 30 then
    raise exception '잠시 뒤에 다시 보내 주세요.';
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
  insert into public.chat_messages (chat_id, sender, body) values (c.id, 'customer', b);
  -- 가게가 아직 안 읽은 글이 처음 생길 때만 알린다
  if c.owner_pinged_at is null or c.owner_pinged_at < c.owner_read_at then
    perform public.enqueue(s.phone, 'chat_owner', '[맡김] 손님 문의가 왔어요: "' || public.chat_preview(left(b, 30)) || '". 맡김 사장님 앱 문의함에서 답해 주세요.',
      jsonb_build_object('shop', s.name, 'title', public.chat_preview(left(b, 30))));
    update public.chats set owner_pinged_at = now() where id = c.id;
  end if;
  update public.chats set last_at = now(), last_text = public.chat_preview(b), last_from = 'customer', customer_read_at = now() where id = c.id;
  return c.id;
end;
$$;

-- ── 가게: 답하기 ───────────────────────────────────────────
create function public.chat_reply(p_chat uuid, p_body text) returns void
language plpgsql security definer set search_path = '' as $$
declare
  c public.chats;
  s public.shops;
  ph text;
  b text;
begin
  select * into c from public.chats where id = p_chat for update;
  if not found or not public.my_shop(c.shop_id) then raise exception '문의를 찾지 못했어요.'; end if;
  select * into s from public.shops where id = c.shop_id;
  if s.closed_at is not null then raise exception '문을 닫은 가게예요.'; end if;
  if c.customer_id is null then raise exception '탈퇴한 손님이에요.'; end if;
  if c.blocked_by = 'customer' then raise exception '손님이 대화를 막았어요.'; end if;
  if c.blocked_by = 'owner' then raise exception '내가 막은 대화예요. 차단을 풀고 보내 주세요.'; end if;
  b := public.chat_clean(p_body);
  perform pg_advisory_xact_lock(hashtext('matgim.chat.shop:' || c.shop_id::text));
  if (select count(*) from public.chat_messages m join public.chats k on k.id = m.chat_id
      where k.shop_id = c.shop_id and m.sender = 'owner' and m.created_at > now() - interval '1 hour') >= 200 then
    raise exception '잠시 뒤에 다시 보내 주세요.';
  end if;
  insert into public.chat_messages (chat_id, sender, body) values (c.id, 'owner', b);
  if c.customer_pinged_at is null or c.customer_pinged_at < c.customer_read_at then
    select public.kr_phone(phone) into ph from auth.users where id = c.customer_id;
    perform public.enqueue(ph, 'chat_customer', '[맡김] ' || s.name || '에서 문의에 답했어요. 맡김 앱에서 확인해 주세요.',
      jsonb_build_object('shop', s.name));
    update public.chats set customer_pinged_at = now() where id = c.id;
  end if;
  update public.chats set last_at = now(), last_text = public.chat_preview(b), last_from = 'owner', owner_read_at = now() where id = c.id;
end;
$$;

-- ── 읽음 (내 쪽) ────────────────────────────────────────────
create function public.chat_read(p_chat uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare
  c public.chats;
begin
  select * into c from public.chats where id = p_chat;
  if not found then raise exception '문의를 찾지 못했어요.'; end if;
  if c.customer_id = auth.uid() then
    update public.chats set customer_read_at = now() where id = p_chat;
  elsif public.my_shop(c.shop_id) then
    update public.chats set owner_read_at = now() where id = p_chat;
  else
    raise exception '문의를 찾지 못했어요.';
  end if;
end;
$$;

-- ── 차단 · 풀기 (막은 쪽만 풀 수 있다) ─────────────────────────
create function public.chat_block(p_chat uuid, p_on boolean) returns void
language plpgsql security definer set search_path = '' as $$
declare
  c public.chats;
  side text;
begin
  select * into c from public.chats where id = p_chat for update;
  if not found then raise exception '문의를 찾지 못했어요.'; end if;
  side := case when c.customer_id = auth.uid() then 'customer' when public.my_shop(c.shop_id) then 'owner' end;
  if side is null then raise exception '문의를 찾지 못했어요.'; end if;
  if p_on then
    if c.blocked_by is not null and c.blocked_by <> side then return; end if;  -- 이미 상대가 막았다
    update public.chats set blocked_by = side where id = p_chat;
  else
    if c.blocked_by is distinct from side then return; end if;
    update public.chats set blocked_by = null where id = p_chat;
  end if;
end;
$$;

-- ── 신고 (운영자가 본다). 같은 대화는 한 번만, 다시 하면 까닭만 바뀐다 ─────
create function public.chat_report(p_chat uuid, p_reason text) returns void
language plpgsql security definer set search_path = '' as $$
declare
  c public.chats;
  side text;
begin
  select * into c from public.chats where id = p_chat;
  if not found then raise exception '문의를 찾지 못했어요.'; end if;
  side := case when c.customer_id = auth.uid() then 'customer' when public.my_shop(c.shop_id) then 'owner' end;
  if side is null then raise exception '문의를 찾지 못했어요.'; end if;
  if char_length(btrim(coalesce(p_reason, ''))) not between 1 and 100 then raise exception '신고 까닭을 100자 안으로 골라 주세요.'; end if;
  insert into public.chat_reports (chat_id, reporter, reason) values (p_chat, side, btrim(p_reason))
  on conflict (chat_id, reporter) do update set reason = excluded.reason, status = 'pending', created_at = now();
end;
$$;

revoke all on function public.chat_clean(text) from public, anon;
revoke all on function public.chat_send(uuid, text) from public, anon;
revoke all on function public.chat_reply(uuid, text) from public, anon;
revoke all on function public.chat_read(uuid) from public, anon;
revoke all on function public.chat_block(uuid, boolean) from public, anon;
revoke all on function public.chat_report(uuid, text) from public, anon;
grant execute on function public.chat_send(uuid, text) to authenticated;
grant execute on function public.chat_reply(uuid, text) to authenticated;
grant execute on function public.chat_read(uuid) to authenticated;
grant execute on function public.chat_block(uuid, boolean) to authenticated;
grant execute on function public.chat_report(uuid, text) to authenticated;

-- ── 운영자: 문의 신고 보기 · 끝내기 ───────────────────────────
create function public.admin_chat_reports() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  perform public.admin_guard();
  return coalesce((
    select jsonb_agg(to_jsonb(x) order by x.first_at) from (
      select c.id as chat_id, s.name as shop, c.who, c.blocked_by,
        min(r.created_at) as first_at,
        string_agg(case r.reporter when 'customer' then '손님: ' else '가게: ' end || r.reason, ' / ') as reasons,
        (select jsonb_agg(jsonb_build_object('from', m.sender, 'body', m.body, 'at', m.created_at) order by m.id)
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

-- p_block: 손님 쪽에서 막기('owner' 로 막아 손님이 더 못 보내게) — 운영자가 보고 막을 때
create function public.admin_close_chat_report(p_chat uuid, p_block boolean) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform public.admin_guard();
  update public.chat_reports set status = 'done' where chat_id = p_chat and status = 'pending';
  if p_block then update public.chats set blocked_by = coalesce(blocked_by, 'owner') where id = p_chat; end if;
  perform public.admin_note(case when p_block then 'chat_block' else 'chat_keep' end, p_chat::text, '{}'::jsonb);
end;
$$;
revoke all on function public.admin_chat_reports() from public, anon, authenticated;
revoke all on function public.admin_close_chat_report(uuid, boolean) from public, anon, authenticated;
grant execute on function public.admin_chat_reports() to authenticated;
grant execute on function public.admin_close_chat_report(uuid, boolean) to authenticated;

-- 현황 첫 화면의 '처리할 일'에 문의 신고 수를 더한다
create or replace function public.admin_chat_report_count() returns integer
language sql stable security definer set search_path = '' as $$
  select count(distinct chat_id)::integer from public.chat_reports where status = 'pending' and public.is_admin();
$$;
revoke all on function public.admin_chat_report_count() from public, anon, authenticated;
grant execute on function public.admin_chat_report_count() to authenticated;

-- ── 탈퇴: 그 손님의 문의 글을 지운다 ─────────────────────────
create function public.profiles_deleted_chats() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  delete from public.chats where customer_id = new.id;
  return new;
end;
$$;
revoke all on function public.profiles_deleted_chats() from public, anon, authenticated;
create trigger profiles_deleted_chats after update of deleted_at on public.profiles
  for each row when (old.deleted_at is null and new.deleted_at is not null)
  execute function public.profiles_deleted_chats();
