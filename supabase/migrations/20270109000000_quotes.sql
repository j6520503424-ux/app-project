-- 맡김: 견적 (인테리어·설비·이사·판금·가구처럼 보고 나서 금액이 정해지는 일)
--
-- 손님: 견적 요청 (무엇을·어디·자세히·사진·희망 시기)
-- 가게: 방문 일정 잡기(보러 가기) → 견적서 보내기(항목·합계·시작 예정일·기간·유효기간). 받기 전까지 고쳐 보낼 수 있다.
-- 손님: 견적 수락 → 그 금액으로 맡은 일이 생긴다(접수 단계). 이후는 다른 일과 같다(기록·추가 작업 동의·완료·결제).
-- 금액은 손님이 수락한 그대로다: 사장님 앱이 바꿀 수 없다. 더 드는 일은 추가 작업 동의로.
-- 손님·가게 누구나 끝내기(취소·거절) 가능. 견적은 유효기간이 지나면 수락할 수 없다.

alter table public.shops add column quote_on boolean;  -- null 이면 업종 기본값
grant update (quote_on) on public.shops to authenticated;

create or replace function public.quote_open(s public.shops) returns boolean
language sql stable set search_path = '' as $$
  select s.closed_at is null and coalesce(s.quote_on, s.industry in ('home', 'plumb', 'move', 'body', 'furniture'));
$$;

create table public.quotes (
  id uuid primary key default gen_random_uuid(),
  shop_id uuid not null references public.shops (id) on delete cascade,
  customer_id uuid references auth.users (id) on delete set null,
  customer_phone text not null default '',
  title text not null check (char_length(btrim(title)) between 2 and 40),
  area text not null default '' check (char_length(area) <= 40),
  detail text not null default '' check (char_length(detail) <= 1000),
  want_date date,
  photos text[] not null default '{}' check (cardinality(photos) <= 6),
  status text not null default 'requested' check (status in ('requested', 'visit', 'quoted', 'accepted', 'declined', 'cancelled')),
  visit_date date,
  visit_time time,
  visit_note text not null default '' check (char_length(visit_note) <= 200),
  items jsonb not null default '[]',
  total integer check (total is null or total > 0),
  start_date date,
  days smallint check (days is null or days between 1 and 365),
  valid_until date,
  note text not null default '' check (char_length(note) <= 300),
  quoted_at timestamptz,
  job_id uuid references public.jobs (id) on delete set null,
  closed_by text check (closed_by in ('customer', 'owner')),
  reason text not null default '' check (char_length(reason) <= 100),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index quotes_shop_idx on public.quotes (shop_id, created_at desc);
create index quotes_customer_idx on public.quotes (customer_id, created_at desc);
alter table public.quotes enable row level security;
create policy "내 견적" on public.quotes for select to authenticated
  using (customer_id = (select auth.uid()) or public.my_shop(shop_id));
create policy "견적 요청" on public.quotes for insert to authenticated
  with check (customer_id = (select auth.uid()));
grant select on public.quotes to authenticated;
grant insert (shop_id, title, area, detail, want_date, photos) on public.quotes to authenticated;

alter table public.jobs add column quote_id uuid references public.quotes (id) on delete set null;

-- ── 손님 요청 ────────────────────────────────────────────
create function public.quotes_before_insert() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  s public.shops;
  me uuid := auth.uid();
  p text;
begin
  if me is null then raise exception '로그인이 필요해요.'; end if;
  select * into s from public.shops where id = new.shop_id;
  if not found or not public.quote_open(s) then raise exception '이 가게는 앱으로 견적을 받지 않아요. 가게에 전화해 주세요.'; end if;
  if s.owner_id = me then raise exception '내 가게에는 견적을 요청할 수 없어요.'; end if;
  new.customer_id := me;
  select public.kr_phone(phone) into new.customer_phone from auth.users where id = me;
  if coalesce(new.customer_phone, '') = '' then raise exception '휴대폰 번호 인증 뒤에 요청할 수 있어요.'; end if;
  new.title := btrim(new.title);
  new.area := btrim(coalesce(new.area, ''));
  new.detail := btrim(coalesce(new.detail, ''));
  if public.has_link(new.title) or public.has_link(new.area) or public.has_link(new.detail) then
    raise exception '견적 요청에는 주소(링크)를 넣을 수 없어요.';
  end if;
  if new.want_date is not null and (new.want_date < (now() at time zone 'Asia/Seoul')::date or new.want_date > (now() at time zone 'Asia/Seoul')::date + 365) then
    raise exception '희망 시기를 다시 골라 주세요.';
  end if;
  foreach p in array coalesce(new.photos, '{}') loop
    if p not like me::text || '/%' or p like '%..%' then raise exception '사진을 다시 올려 주세요.'; end if;
  end loop;
  perform pg_advisory_xact_lock(hashtext('matgim.quote:' || me::text));
  if exists (select 1 from public.quotes q where q.customer_id = me and q.shop_id = new.shop_id and q.status in ('requested', 'visit', 'quoted')) then
    raise exception '이 가게에 답을 기다리는 견적 요청이 이미 있어요.';
  end if;
  if (select count(*) from public.quotes q where q.customer_id = me and q.created_at > now() - interval '24 hours') >= 10 then
    raise exception '오늘은 견적 요청을 더 보낼 수 없어요. 내일 다시 해 주세요.';
  end if;
  new.status := 'requested';
  new.visit_date := null; new.visit_time := null; new.visit_note := '';
  new.items := '[]'; new.total := null; new.start_date := null; new.days := null; new.valid_until := null; new.note := '';
  new.quoted_at := null; new.job_id := null; new.closed_by := null; new.reason := '';
  new.created_at := now(); new.updated_at := now();
  perform public.enqueue(s.phone, 'quote_new', '[맡김] 새 견적 요청: ' || new.title || '. 맡김 사장님 앱에서 답해 주세요.',
    jsonb_build_object('shop', s.name, 'title', new.title));
  return new;
end;
$$;
create trigger quotes_before_insert before insert on public.quotes
  for each row execute function public.quotes_before_insert();

-- 견적 사진: quote-photos/<손님 id>/<파일>. 올린 손님과 그 사진이 들어간 견적의 가게만 본다.
insert into storage.buckets (id, name, public) values ('quote-photos', 'quote-photos', false) on conflict (id) do nothing;
create policy "견적 사진 올리기" on storage.objects for insert to authenticated
  with check (bucket_id = 'quote-photos' and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy "견적 사진 보기" on storage.objects for select to authenticated
  using (bucket_id = 'quote-photos' and (
    (storage.foldername(name))[1] = (select auth.uid())::text
    or exists (select 1 from public.quotes q where name = any (q.photos) and public.my_shop(q.shop_id))
  ));

-- ── 가게: 방문 일정 ───────────────────────────────────────
create function public.quote_visit(p_quote uuid, p_date date, p_time time, p_note text default '') returns void
language plpgsql security definer set search_path = '' as $$
declare
  q public.quotes;
  s public.shops;
  today date := (now() at time zone 'Asia/Seoul')::date;
begin
  select * into q from public.quotes where id = p_quote for update;
  if not found or not public.my_shop(q.shop_id) then raise exception '견적 요청을 찾지 못했어요.'; end if;
  if q.status not in ('requested', 'visit') then raise exception '이미 견적을 보냈거나 끝난 요청이에요.'; end if;
  if p_date is null or p_time is null or p_date < today or p_date > today + 60 then raise exception '방문 날짜를 다시 골라 주세요.'; end if;
  if char_length(coalesce(p_note, '')) > 200 or public.has_link(p_note) then raise exception '메모는 200자 안으로, 주소(링크) 없이 적어 주세요.'; end if;
  update public.quotes set status = 'visit', visit_date = p_date, visit_time = p_time, visit_note = btrim(coalesce(p_note, '')), updated_at = now()
    where id = p_quote;
  select * into s from public.shops where id = q.shop_id;
  perform public.enqueue(q.customer_phone, 'quote_visit',
    '[맡김] ' || s.name || '에서 ' || to_char(p_date, 'FMMM"월" FMDD"일"') || ' ' || public.hm_kr(p_time) || '에 보러 가요 (' || q.title || '). 안 되면 가게에 전화해 주세요.',
    jsonb_build_object('shop', s.name, 'title', q.title, 'date', p_date, 'time', public.hm_kr(p_time)));
end;
$$;

-- ── 가게: 견적서 보내기 (받기 전까지 고쳐 보낼 수 있다) ──────────
create function public.quote_send(p_quote uuid, p_items jsonb, p_start date, p_days integer, p_valid_days integer, p_note text default '') returns integer
language plpgsql security definer set search_path = '' as $$
declare
  q public.quotes;
  s public.shops;
  today date := (now() at time zone 'Asia/Seoul')::date;
  it jsonb;
  tot bigint := 0;
  clean jsonb := '[]';
  nm text;
  amt numeric;
begin
  select * into q from public.quotes where id = p_quote for update;
  if not found or not public.my_shop(q.shop_id) then raise exception '견적 요청을 찾지 못했어요.'; end if;
  if q.status not in ('requested', 'visit', 'quoted') then raise exception '이미 끝난 요청이에요.'; end if;
  if jsonb_typeof(p_items) <> 'array' or jsonb_array_length(p_items) not between 1 and 20 then raise exception '견적 항목을 1~20줄로 적어 주세요.'; end if;
  for it in select * from jsonb_array_elements(p_items) loop
    nm := btrim(coalesce(it ->> 'name', ''));
    if char_length(nm) not between 1 and 40 or public.has_link(nm) then raise exception '항목 이름을 40자 안으로 적어 주세요.'; end if;
    if jsonb_typeof(it -> 'amount') <> 'number' then raise exception '항목 금액을 적어 주세요.'; end if;
    amt := (it ->> 'amount')::numeric;
    if amt <> trunc(amt) or amt < 0 or amt > 100000000 then raise exception '항목 금액을 다시 적어 주세요.'; end if;
    tot := tot + amt::bigint;
    clean := clean || jsonb_build_array(jsonb_build_object('name', nm, 'amount', amt::integer));
  end loop;
  if tot < 1000 or tot > 500000000 then raise exception '합계는 1,000원 ~ 5억 원이에요.'; end if;
  if p_start is not null and (p_start < today or p_start > today + 365) then raise exception '시작 예정일을 다시 골라 주세요.'; end if;
  if p_days is not null and p_days not between 1 and 365 then raise exception '기간을 다시 적어 주세요.'; end if;
  if coalesce(p_valid_days, 0) not between 1 and 30 then raise exception '견적 유효기간은 1~30일이에요.'; end if;
  if char_length(coalesce(p_note, '')) > 300 or public.has_link(p_note) then raise exception '안내는 300자 안으로, 주소(링크) 없이 적어 주세요.'; end if;
  update public.quotes set status = 'quoted', items = clean, total = tot::integer, start_date = p_start, days = p_days,
    valid_until = today + p_valid_days, note = btrim(coalesce(p_note, '')), quoted_at = now(), updated_at = now()
    where id = p_quote;
  select * into s from public.shops where id = q.shop_id;
  perform public.enqueue(q.customer_phone, 'quote_sent',
    '[맡김] ' || s.name || ' 견적이 왔어요: ' || q.title || ' ' || public.won(tot::integer) || '. ' || to_char(today + p_valid_days, 'FMMM"월" FMDD"일"') || '까지 맡김 앱에서 확인해 주세요.',
    jsonb_build_object('shop', s.name, 'title', q.title, 'total', public.won(tot::integer)));
  return tot::integer;
end;
$$;

-- ── 끝내기: 가게 거절 · 손님 취소 ─────────────────────────────
create function public.quote_close(p_quote uuid, p_reason text default '') returns void
language plpgsql security definer set search_path = '' as $$
declare
  q public.quotes;
  s public.shops;
  owner boolean;
begin
  select * into q from public.quotes where id = p_quote for update;
  if not found then raise exception '견적을 찾지 못했어요.'; end if;
  owner := public.my_shop(q.shop_id);
  if not owner and q.customer_id is distinct from auth.uid() then raise exception '견적을 찾지 못했어요.'; end if;
  if q.status not in ('requested', 'visit', 'quoted') then raise exception '이미 끝난 견적이에요.'; end if;
  if char_length(coalesce(p_reason, '')) > 100 or public.has_link(p_reason) then raise exception '까닭은 100자 안으로 적어 주세요.'; end if;
  update public.quotes set status = case when owner then 'declined' else 'cancelled' end, closed_by = case when owner then 'owner' else 'customer' end,
    reason = btrim(coalesce(p_reason, '')), updated_at = now()
    where id = p_quote;
  select * into s from public.shops where id = q.shop_id;
  if owner then
    perform public.enqueue(q.customer_phone, 'quote_declined', '[맡김] ' || s.name || '에서 견적 요청(' || q.title || ')에 답하기 어렵대요'
      || case when btrim(coalesce(p_reason, '')) <> '' then ': ' || btrim(p_reason) else '' end || '.', jsonb_build_object('shop', s.name, 'title', q.title));
  else
    perform public.enqueue(s.phone, 'quote_cancelled', '[맡김] 손님이 견적 요청(' || q.title || ')을 거뒀어요.', jsonb_build_object('title', q.title));
  end if;
end;
$$;

-- ── 손님: 수락 → 맡은 일 ─────────────────────────────────
create function public.quote_accept(p_quote uuid) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  q public.quotes;
  s public.shops;
  jid uuid;
  today date := (now() at time zone 'Asia/Seoul')::date;
begin
  select * into q from public.quotes where id = p_quote for update;
  if not found or q.customer_id is distinct from auth.uid() then raise exception '견적을 찾지 못했어요.'; end if;
  if q.status <> 'quoted' then raise exception '수락할 수 있는 견적이 아니에요.'; end if;
  if q.valid_until < today then raise exception '견적 유효기간이 지났어요. 가게에 다시 요청해 주세요.'; end if;
  select * into s from public.shops where id = q.shop_id;
  if s.closed_at is not null then raise exception '문을 닫은 가게예요.'; end if;
  insert into public.jobs (shop_id, customer_phone, customer_id, item, service, base_price, note, stage, quote_id)
  values (q.shop_id, q.customer_phone, q.customer_id, case when q.area <> '' then q.area else q.title end, q.title, q.total, '', 0, q.id)
  returning id into jid;
  insert into public.job_events (job_id, text) values (jid, '손님이 견적을 수락했어요 · 합계 ' || public.won(q.total)
    || case when q.start_date is not null then ' · 시작 예정 ' || to_char(q.start_date, 'FMMM"월" FMDD"일"') else '' end
    || case when q.days is not null then ' · ' || q.days || '일' else '' end);
  update public.quotes set status = 'accepted', job_id = jid, updated_at = now() where id = p_quote;
  perform public.enqueue(s.phone, 'quote_accepted', '[맡김] 손님이 견적을 수락했어요: ' || q.title || ' ' || public.won(q.total) || '. 맡은 일에 들어왔어요.',
    jsonb_build_object('title', q.title, 'total', public.won(q.total)));
  return jid;
end;
$$;

revoke all on function public.quote_visit(uuid, date, time, text) from public, anon;
revoke all on function public.quote_send(uuid, jsonb, date, integer, integer, text) from public, anon;
revoke all on function public.quote_close(uuid, text) from public, anon;
revoke all on function public.quote_accept(uuid) from public, anon;
grant execute on function public.quote_visit(uuid, date, time, text) to authenticated;
grant execute on function public.quote_send(uuid, jsonb, date, integer, integer, text) to authenticated;
grant execute on function public.quote_close(uuid, text) to authenticated;
grant execute on function public.quote_accept(uuid) to authenticated;

-- 견적으로 정한 금액은 사장님 앱이 바꾸지 못한다 (더 드는 일은 추가 작업 동의로)
create function public.jobs_quote_guard() returns trigger
language plpgsql set search_path = '' as $$
begin
  if current_user = 'authenticated' and old.quote_id is not null
     and (new.base_price is distinct from old.base_price or new.quote_id is distinct from old.quote_id) then
    raise exception '손님이 수락한 견적 금액은 바꿀 수 없어요. 더 드는 일은 추가 작업으로 손님 동의를 받아 주세요.';
  end if;
  if current_user = 'authenticated' and old.quote_id is null and new.quote_id is not null then
    raise exception '견적은 손님이 수락할 때만 이어져요.';
  end if;
  return new;
end;
$$;
create trigger jobs_quote_guard before update on public.jobs for each row execute function public.jobs_quote_guard();
create function public.jobs_quote_insert_guard() returns trigger
language plpgsql set search_path = '' as $$
begin
  if current_user = 'authenticated' and new.quote_id is not null then raise exception '견적은 손님이 수락할 때만 이어져요.'; end if;
  return new;
end;
$$;
create trigger jobs_quote_insert_guard before insert on public.jobs for each row execute function public.jobs_quote_insert_guard();

-- 견적으로 들어온 일은 예약 자리를 잡지 않는다 (공사 일정은 견적의 시작일·기간)
create or replace function public.job_holds(p_shop uuid, p_date date)
returns table (job_id uuid, shop_id uuid, start_m integer, end_m integer, seat text, drop_off boolean, count_only boolean)
language sql stable security definer set search_path = '' as $$
  select j.id, j.shop_id, st.a,
         case when coalesce(m.drop_off, false) then st.a + s.booking_slot
              else least(public.hm(x.t::time) + greatest(coalesce(nullif(j.minutes, 0), m.minutes, 0), s.booking_slot), 1440) end,
         m.seat, coalesce(m.drop_off, false), (j.stage >= 3 or j.closed_offline_at is not null)
  from public.jobs j
  join public.shops s on s.id = j.shop_id
  cross join lateral (select j.created_at at time zone 'Asia/Seoul' as t) x
  cross join lateral (select (public.hm(x.t::time) / s.booking_slot) * s.booking_slot as a) st
  left join lateral (
    select mm.seat, mm.drop_off, mm.minutes from public.shop_menu mm
    where mm.shop_id = j.shop_id and mm.name = j.service order by mm.sort limit 1
  ) m on true
  where (p_shop is null or j.shop_id = p_shop) and j.booking_id is null and j.quote_id is null and x.t::date = p_date;
$$;

-- ── 탈퇴: 견적 요청 내용·사진도 지운다 ──
-- 기존 delete_account 는 그대로 두고(이름만 바꿔) 견적 정리를 덧붙인다.
alter function public.delete_account(uuid) rename to delete_account_core;
revoke all on function public.delete_account_core(uuid) from public, anon, authenticated, service_role;

create function public.delete_account(p_uid uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  res jsonb;
  qfiles jsonb;
  masked text;
begin
  res := public.delete_account_core(p_uid);
  masked := '00' || lpad((abs(hashtext('matgim:' || p_uid::text)::bigint) % 1000000000)::text, 9, '0');
  select coalesce(jsonb_agg(jsonb_build_object('bucket', 'quote-photos', 'path', p)), '[]'::jsonb) into qfiles
    from public.quotes q, unnest(q.photos) p where q.customer_id = p_uid;
  -- 답을 기다리던 요청은 닫고, 내용·사진·번호를 지운다 (수락한 견적은 맡은 일 기록으로 금액만 남는다)
  update public.quotes set
    status = case when status in ('requested', 'visit', 'quoted') then 'cancelled' else status end,
    closed_by = case when status in ('requested', 'visit', 'quoted') then 'customer' else closed_by end,
    customer_phone = masked, area = '', detail = '', photos = '{}', visit_note = '', reason = '', updated_at = now()
    where customer_id = p_uid;
  return jsonb_set(res, '{files}', coalesce(res->'files', '[]'::jsonb) || qfiles);
end;
$$;
revoke all on function public.delete_account(uuid) from public, anon, authenticated;
grant execute on function public.delete_account(uuid) to service_role;
