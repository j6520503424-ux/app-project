-- 가게 꾸미기(손님에게 보이는 프로필 · 가격표 · 작업 사진)와 예약.
-- 앱의 packages/core/src/biz/profile.ts, booking.ts 와 같은 모양.

-- ── 가게 꾸미기 ─────────────────────────────────────────────
alter table public.shops
  add column intro text not null default '' check (char_length(intro) <= 300),
  add column tags text[] not null default '{}' check (cardinality(tags) <= 5),
  add column notice text not null default '' check (char_length(notice) <= 80),
  -- 월~일 7칸: [{"closed":false,"open":"09:00","close":"19:00"}, ...]
  add column hours jsonb not null default '[]'::jsonb check (jsonb_typeof(hours) = 'array'),
  add column cover_path text,
  add column logo_path text,
  add column booking_auto boolean not null default false,
  add column booking_slot smallint not null default 30 check (booking_slot in (15, 30, 60)),
  add column booking_capacity smallint not null default 1 check (booking_capacity between 1 and 10),
  add column booking_days smallint not null default 14 check (booking_days in (7, 14, 30));

grant update (intro, tags, notice, hours, cover_path, logo_path, booking_auto, booking_slot, booking_capacity, booking_days)
  on public.shops to authenticated;

create table public.shop_menu (
  id uuid primary key default gen_random_uuid(),
  shop_id uuid not null references public.shops (id) on delete cascade,
  name text not null check (char_length(name) between 1 and 40),
  price integer not null check (price > 0),
  price_from boolean not null default false,
  minutes integer not null default 0 check (minutes between 0 and 1440),
  note text not null default '' check (char_length(note) <= 40),
  sort smallint not null default 0
);
create index shop_menu_shop_idx on public.shop_menu (shop_id, sort);

create table public.shop_gallery (
  id uuid primary key default gen_random_uuid(),
  shop_id uuid not null references public.shops (id) on delete cascade,
  path text not null,
  caption text not null default '' check (char_length(caption) <= 40),
  sort smallint not null default 0
);
create index shop_gallery_shop_idx on public.shop_gallery (shop_id, sort);

alter table public.shop_menu enable row level security;
alter table public.shop_gallery enable row level security;

grant select, insert, update, delete on public.shop_menu, public.shop_gallery to authenticated;
create policy "가격표 보기" on public.shop_menu for select to authenticated using (true);
create policy "내 가격표" on public.shop_menu for all to authenticated
  using (public.my_shop(shop_id)) with check (public.my_shop(shop_id));
create policy "작업 사진 보기" on public.shop_gallery for select to authenticated using (true);
create policy "내 작업 사진" on public.shop_gallery for all to authenticated
  using (public.my_shop(shop_id)) with check (public.my_shop(shop_id));

-- 대표 사진·로고·작업 사진: 누구나 볼 수 있는 버킷. 올리기는 자기 폴더(사장님 id)에만.
insert into storage.buckets (id, name, public)
values ('shop-public', 'shop-public', true)
on conflict (id) do nothing;

create policy "가게 사진 올리기" on storage.objects for insert to authenticated
  with check (bucket_id = 'shop-public' and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy "가게 사진 바꾸기" on storage.objects for update to authenticated
  using (bucket_id = 'shop-public' and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy "가게 사진 지우기" on storage.objects for delete to authenticated
  using (bucket_id = 'shop-public' and (storage.foldername(name))[1] = (select auth.uid())::text);

-- ── 예약 ────────────────────────────────────────────────────
create table public.bookings (
  id uuid primary key default gen_random_uuid(),
  shop_id uuid not null references public.shops (id) on delete cascade,
  customer_id uuid not null references auth.users (id) on delete cascade,
  customer_phone text not null,
  menu_id uuid references public.shop_menu (id) on delete set null,
  -- 아래 넷은 예약할 때 가격표에서 서버가 복사한다 (손님이 금액을 정할 수 없음).
  service text not null,
  price integer not null check (price > 0),
  price_from boolean not null default false,
  minutes integer not null default 0,
  item text not null default '' check (char_length(item) <= 60),
  request text not null default '' check (char_length(request) <= 200),
  date date not null,
  time time not null,
  status text not null default 'requested'
    check (status in ('requested', 'proposed', 'confirmed', 'done', 'declined', 'cancelled', 'noshow')),
  proposed_date date,
  proposed_time time,
  reason text check (char_length(reason) <= 60),
  cancelled_by text check (cancelled_by in ('customer', 'owner')),
  job_id uuid references public.jobs (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index bookings_shop_idx on public.bookings (shop_id, date, time);
create index bookings_customer_idx on public.bookings (customer_id, date desc);

alter table public.jobs add column booking_id uuid references public.bookings (id) on delete set null;

alter table public.bookings enable row level security;

grant select on public.bookings to authenticated;
-- 손님이 넣는 칸만. 금액·상태·손님 정보는 아래 트리거가 정한다.
grant insert (shop_id, menu_id, item, request, date, time) on public.bookings to authenticated;
grant update (status, proposed_date, proposed_time, reason) on public.bookings to authenticated;

create policy "예약 보기" on public.bookings for select to authenticated
  using (public.my_shop(shop_id) or customer_id = (select auth.uid()));
create policy "예약하기" on public.bookings for insert to authenticated
  with check (customer_id = (select auth.uid()));
create policy "예약 답하기 (사장님)" on public.bookings for update to authenticated
  using (public.my_shop(shop_id)) with check (public.my_shop(shop_id));
create policy "예약 바꾸기 (손님)" on public.bookings for update to authenticated
  using (customer_id = (select auth.uid())) with check (customer_id = (select auth.uid()));

-- 그 시간에 자리가 남았는지 (같은 시간 예약 수 < capacity)
create function public.booking_slot_free(p_shop uuid, p_date date, p_time time, p_except uuid default null)
returns boolean language sql stable security definer set search_path = '' as $$
  select (
    select count(*) from public.bookings b
    where b.shop_id = p_shop and b.id is distinct from p_except
      and ((b.status in ('requested', 'confirmed') and b.date = p_date and b.time = p_time)
        or (b.status = 'proposed' and b.proposed_date = p_date and b.proposed_time = p_time))
  ) < (select booking_capacity from public.shops where id = p_shop);
$$;

-- 영업시간 안인지, 시간 간격에 맞는지, 받는 기간 안인지 (서울 시간 기준)
create function public.booking_time_ok(p_shop uuid, p_date date, p_time time)
returns boolean language plpgsql stable security definer set search_path = '' as $$
declare
  s public.shops;
  h jsonb;
  local_now timestamp := now() at time zone 'Asia/Seoul';
begin
  select * into s from public.shops where id = p_shop;
  if not found then return false; end if;
  if p_date + p_time < local_now + interval '30 minutes' then return false; end if;
  if p_date > local_now::date + s.booking_days then return false; end if;
  h := s.hours -> (extract(isodow from p_date)::int - 1);
  if h is null or (h ->> 'closed')::boolean then return false; end if;
  if p_time < (h ->> 'open')::time or p_time + make_interval(mins => s.booking_slot) > (h ->> 'close')::time then return false; end if;
  return (extract(epoch from p_time - (h ->> 'open')::time)::int / 60) % s.booking_slot = 0;
end;
$$;

create function public.bookings_before_insert() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  m public.shop_menu;
  auto boolean;
begin
  new.customer_id := auth.uid();
  select phone into new.customer_phone from auth.users where id = new.customer_id;
  if new.customer_phone is null or new.customer_phone = '' then
    raise exception '휴대폰 번호 인증 뒤에 예약할 수 있어요.';
  end if;
  select * into m from public.shop_menu where id = new.menu_id and shop_id = new.shop_id;
  if not found then raise exception '가격표에 있는 작업을 골라 주세요.'; end if;
  new.service := m.name;
  new.price := m.price;
  new.price_from := m.price_from;
  new.minutes := m.minutes;
  -- 같은 시간에 동시에 들어오는 예약끼리 줄을 세운다.
  perform pg_advisory_xact_lock(hashtext(new.shop_id::text || new.date::text || new.time::text));
  if not public.booking_time_ok(new.shop_id, new.date, new.time) then raise exception '예약할 수 없는 시간이에요.'; end if;
  if not public.booking_slot_free(new.shop_id, new.date, new.time) then raise exception '그 시간은 예약이 꽉 찼어요.'; end if;
  select booking_auto into auto from public.shops where id = new.shop_id;
  new.status := case when auto then 'confirmed' else 'requested' end;
  new.proposed_date := null;
  new.proposed_time := null;
  new.reason := null;
  new.cancelled_by := null;
  new.job_id := null;
  new.created_at := now();
  new.updated_at := now();
  return new;
end;
$$;
create trigger bookings_before_insert before insert on public.bookings
  for each row execute function public.bookings_before_insert();

-- 누가 어떤 상태로 바꿀 수 있는지
create function public.bookings_before_update() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  me uuid := auth.uid();
  owner boolean := public.my_shop(old.shop_id);
  move text := old.status || '>' || new.status;
begin
  -- 서버(service role)·도착 접수 함수는 그대로 통과
  if me is null or current_setting('matgim.check_in', true) = 'on' then
    new.updated_at := now();
    return new;
  end if;
  if new.status = old.status then raise exception '예약 상태를 바꿀 때만 고칠 수 있어요.'; end if;
  if owner and move in ('requested>confirmed', 'requested>declined', 'requested>proposed', 'confirmed>cancelled', 'confirmed>noshow', 'proposed>cancelled') then
    if new.status = 'proposed' then
      if new.proposed_date is null or new.proposed_time is null then raise exception '바꿀 시간을 골라 주세요.'; end if;
      perform pg_advisory_xact_lock(hashtext(old.shop_id::text || new.proposed_date::text || new.proposed_time::text));
      if not public.booking_time_ok(old.shop_id, new.proposed_date, new.proposed_time)
        or not public.booking_slot_free(old.shop_id, new.proposed_date, new.proposed_time, old.id) then
        raise exception '그 시간으로는 바꿀 수 없어요.';
      end if;
    else
      new.proposed_date := old.proposed_date;
      new.proposed_time := old.proposed_time;
    end if;
    if new.status in ('declined', 'cancelled') and coalesce(new.reason, '') = '' then raise exception '이유를 골라 주세요.'; end if;
    if new.status = 'cancelled' then new.cancelled_by := 'owner'; end if;
  elsif old.customer_id = me and move in ('requested>cancelled', 'confirmed>cancelled', 'proposed>cancelled', 'proposed>confirmed') then
    if new.status = 'confirmed' then
      -- 사장님이 제안한 시간을 받아들임
      new.date := old.proposed_date;
      new.time := old.proposed_time;
    end if;
    new.proposed_date := null;
    new.proposed_time := null;
    if new.status = 'cancelled' then new.cancelled_by := 'customer'; end if;
  else
    raise exception '이 예약을 그렇게 바꿀 수 없어요.';
  end if;
  new.updated_at := now();
  return new;
end;
$$;
create trigger bookings_before_update before update on public.bookings
  for each row execute function public.bookings_before_update();

-- 손님 도착 · 접수: 확정 예약을 맡은 일로 넘긴다 (사장님만).
create function public.check_in_booking(p_booking uuid) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  b public.bookings;
  j uuid;
begin
  select * into b from public.bookings where id = p_booking for update;
  if not found or not public.my_shop(b.shop_id) then raise exception '예약을 찾지 못했어요.'; end if;
  if b.status <> 'confirmed' then raise exception '확정된 예약만 접수할 수 있어요.'; end if;
  insert into public.jobs (shop_id, customer_phone, customer_id, item, service, base_price, note, booking_id)
  values (b.shop_id, b.customer_phone, b.customer_id, b.item, b.service, b.price, b.request, b.id)
  returning id into j;
  insert into public.job_events (job_id, text)
  values (j, '예약 손님 도착 · ' || to_char(b.time, 'HH24:MI') || ' 예약');
  perform set_config('matgim.check_in', 'on', true);
  update public.bookings set status = 'done', job_id = j where id = b.id;
  perform set_config('matgim.check_in', 'off', true);
  return j;
end;
$$;

revoke execute on function public.check_in_booking(uuid) from public, anon;
grant execute on function public.check_in_booking(uuid) to authenticated;
revoke execute on function public.booking_slot_free(uuid, date, time, uuid) from public, anon;
revoke execute on function public.booking_time_ok(uuid, date, time) from public, anon;
grant execute on function public.booking_slot_free(uuid, date, time, uuid), public.booking_time_ok(uuid, date, time) to authenticated;
