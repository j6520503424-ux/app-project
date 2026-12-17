-- 앱을 실제 서버에 붙일 때 필요한 것 (packages/core/src/live 와 짝).
--  1. 후기에 받은 포인트를 남긴다 → 손님 앱에 '포인트 지급 후기'로 보인다 (표시광고법)
--  2. 손님 앱이 빈 시간을 계산하도록, 남의 예약은 시간만 · 막은 시간은 날짜·시각만 내준다
--  3. 사장님 알림은 사장님 휴대폰(로그인 번호)으로. 가게 전화가 02-… 같은 유선이면 문자를 못 받는다.
--     같은 예약의 미리 알림이 두 번 쌓이지 않게. 보내는 쪽이 동시에 두 번 돌아도 한 번만 가게.
--  4. 권한 잠그기: Supabase 는 새 표를 기본으로 앱 사용자(anon·authenticated)에게 전부 열어 둔다.
--     그러면 "손님은 예약 상태만 바꾼다" 같은 칸 단위 제한이 듣지 않는다 (금액·날짜를 직접 고칠 수 있음).
--     모두 닫고, 앱이 쓰는 칸만 다시 연다.

-- ── 1. 포인트 지급 후기 ──────────────────────────────────────
alter table public.reviews add column points integer not null default 0 check (points >= 0);

create function public.reviews_points_mark() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  -- reviews_points (after insert) 와 같은 조건: 결제가 있고 0원이 아니면 500P
  new.points := case when exists (select 1 from public.payments p where p.job_id = new.job_id and p.total > 0) then 500 else 0 end;
  return new;
end;
$$;
create trigger reviews_points_mark before insert on public.reviews
  for each row execute function public.reviews_points_mark();

-- ── 2. 빈 시간 계산용 ────────────────────────────────────────
-- 아직 자리를 차지하는 예약 (오늘부터 31일). 누가 했는지·무엇을 맡기는지는 내주지 않는다.
create function public.market_busy()
returns table (id uuid, shop_id uuid, date date, "time" time, minutes integer, status text, proposed_date date, proposed_time time)
language sql stable security definer set search_path = '' as $$
  select b.id, b.shop_id, b.date, b.time, b.minutes, b.status, b.proposed_date, b.proposed_time
  from public.bookings b
  where b.status in ('requested', 'proposed', 'confirmed')
    and b.date between (now() at time zone 'Asia/Seoul')::date and (now() at time zone 'Asia/Seoul')::date + 31;
$$;
revoke all on function public.market_busy() from public, anon;
grant execute on function public.market_busy() to authenticated;

-- 사장님이 막은 시간 (까닭은 빼고). 손님에게는 '예약 마감'으로만 보인다.
create function public.market_blocks()
returns table (id uuid, shop_id uuid, date date, from_time time, to_time time)
language sql stable security definer set search_path = '' as $$
  select k.id, k.shop_id, k.date, k.from_time, k.to_time
  from public.shop_blocks k
  where k.date >= (now() at time zone 'Asia/Seoul')::date;
$$;
revoke all on function public.market_blocks() from public, anon;
grant execute on function public.market_blocks() to authenticated;

-- ── 3. 사장님 알림 번호 · 미리 알림 한 번만 ─────────────────────
create function public.owner_phone(p_shop uuid) returns text
language sql stable security definer set search_path = '' as $$
  select coalesce(
    (select public.kr_phone(u.phone) from public.shops s join auth.users u on u.id = s.owner_id
     where s.id = p_shop and public.kr_phone(u.phone) ~ '^01[016789][0-9]{7,8}$'),
    (select s.phone from public.shops s where s.id = p_shop));
$$;
revoke all on function public.owner_phone(uuid) from public, anon, authenticated;

create or replace function public.notify_booking() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  s public.shops;
  boss text;
  at_txt text := public.md_kr(new.date) || ' ' || public.hm_kr(new.time);
  starts timestamptz := (new.date + new.time) at time zone 'Asia/Seoul';
  moved boolean := tg_op = 'INSERT' or new.date is distinct from old.date or new.time is distinct from old.time;
  v jsonb;
begin
  select * into s from public.shops where id = new.shop_id;
  boss := public.owner_phone(new.shop_id);
  v := jsonb_build_object('shop', s.name, 'service', new.service, 'when', at_txt, 'booking_id', new.id, 'date', new.date, 'time', public.hm_kr(new.time));
  if tg_op = 'INSERT' or new.status is distinct from old.status or moved then
    if new.status = 'confirmed' then
      if moved or old.status = 'requested' then
        perform public.enqueue(new.customer_phone, 'booking_confirmed', '[맡김] ' || s.name || ' ' || at_txt || ' ' || new.service || ' 예약이 확정됐어요.', v);
        perform public.enqueue(boss, 'owner_booking', '[맡김 사장님] ' || case when tg_op = 'INSERT' then '새 예약' else '예약 변경' end || ' · ' || at_txt || ' ' || new.service, v);
      elsif old.status = 'proposed' then
        -- 손님이 바꾼 시간 대신 원래 시간을 고름
        perform public.enqueue(boss, 'owner_booking', '[맡김 사장님] 손님이 원래 시간을 원해요 · ' || at_txt || ' ' || new.service, v);
      end if;
      -- 미리 알림은 예약마다 한 번만 (전에 쌓인 것은 지우고 다시)
      delete from public.notify_queue q where q.sent_at is null and q.kind in ('remind_day', 'remind_hour') and q.vars ->> 'booking_id' = new.id::text;
      if s.booking_remind_day_before then
        perform public.enqueue(new.customer_phone, 'remind_day', '[맡김] 내일 ' || public.hm_kr(new.time) || ' ' || s.name || ' ' || new.service || ' 예약이 있어요.', v,
          ((new.date - 1) + time '19:00') at time zone 'Asia/Seoul');
      end if;
      if s.booking_remind_hour_before then
        perform public.enqueue(new.customer_phone, 'remind_hour', '[맡김] 1시간 뒤 ' || public.hm_kr(new.time) || ' ' || s.name || ' ' || new.service || ' 예약이에요.', v,
          starts - interval '1 hour');
      end if;
    elsif new.status = 'proposed' then
      perform public.enqueue(new.customer_phone, 'booking_proposed', '[맡김] ' || s.name || '에서 예약 시간을 ' || public.md_kr(new.proposed_date) || ' ' || public.hm_kr(new.proposed_time)
        || '로 바꾸자고 했어요. 맡김 앱에서 답해 주세요.', v);
    elsif new.status = 'cancelled' and new.cancelled_by = 'owner' then
      perform public.enqueue(new.customer_phone, 'booking_cancelled', '[맡김] ' || s.name || ' ' || at_txt || ' 예약이 취소됐어요. 이유: ' || coalesce(new.reason, '가게 사정'), v);
    elsif new.status = 'cancelled' and new.cancelled_by = 'customer' then
      perform public.enqueue(boss, 'owner_cancelled', '[맡김 사장님] 손님이 ' || at_txt || ' ' || new.service || ' 예약을 취소했어요.', v);
    end if;
  end if;
  return new;
end;
$$;

create or replace function public.notify_payment() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  j public.jobs;
begin
  select * into j from public.jobs where id = new.job_id;
  perform public.enqueue(public.owner_phone(j.shop_id), 'owner_paid', '[맡김 사장님] ' || coalesce(nullif(j.item, ''), j.service) || ' 결제 완료 ' || public.won(new.total)
    || ' · ' || public.md_kr(new.payout_on) || ' 입금 예정 ' || public.won(new.payout),
    jsonb_build_object('item', coalesce(nullif(j.item, ''), j.service), 'amount', public.won(new.total), 'payout', public.won(new.payout), 'payout_on', public.md_kr(new.payout_on)));
  return new;
end;
$$;

-- 보내기 시작한 줄은 2분 동안 다른 발송이 못 가져간다 (성공하면 sent_at. 실패하면 2분 뒤 다시, 5번까지)
alter table public.notify_queue add column claimed_at timestamptz;
create or replace function public.notify_due(p_limit integer default 50)
returns table (id bigint, to_phone text, kind text, text text, vars jsonb)
language plpgsql security definer set search_path = '' as $$
begin
  update public.notify_queue q set sent_at = now(), error = 'skipped: booking changed'
  where q.sent_at is null and q.kind in ('remind_day', 'remind_hour') and q.send_after <= now()
    and not exists (select 1 from public.bookings b where b.id = public.try_uuid(q.vars ->> 'booking_id')
      and b.status = 'confirmed' and b.date = (q.vars ->> 'date')::date and public.hm_kr(b.time) = q.vars ->> 'time');
  update public.notify_queue q set sent_at = now(), error = 'skipped: too late'
  where q.sent_at is null and q.kind in ('remind_day', 'remind_hour') and q.send_after < now() - interval '50 minutes';
  return query
    update public.notify_queue q set tries = q.tries + 1, claimed_at = now()
    where q.id in (select x.id from public.notify_queue x
                   where x.sent_at is null and x.send_after <= now() and x.tries < 5
                     and (x.claimed_at is null or x.claimed_at < now() - interval '2 minutes')
                   order by x.send_after limit p_limit for update skip locked)
    returning q.id, q.to_phone, q.kind, q.text, q.vars;
end;
$$;
revoke all on function public.notify_due(integer) from public, anon, authenticated;
grant execute on function public.notify_due(integer) to service_role;

-- ── 4. 권한 잠그기 ───────────────────────────────────────────
revoke all on all tables in schema public from anon, authenticated;
alter default privileges in schema public revoke all on tables from anon, authenticated;
alter default privileges in schema public revoke execute on functions from anon;

grant select on public.profiles to authenticated;
grant select, insert on public.consents to authenticated;

grant select on public.shops to authenticated;
grant insert (id, owner_id, industry, name, phone, address, address_detail, biz_no, owner_name) on public.shops to authenticated;
grant update (industry, name, phone, address, address_detail, biz_no, owner_name,
  intro, tags, notice, hours, cover_path, logo_path, booking_auto, booking_slot, booking_capacity, booking_days,
  booking_break_from, booking_break_to, booking_reply_hours, booking_remind_day_before, booking_remind_hour_before, booking_noshow_guard)
  on public.shops to authenticated;

grant select on public.shop_payout_accounts to authenticated;
grant insert (shop_id, bank, account, holder, bankbook_path) on public.shop_payout_accounts to authenticated;
grant update (shop_id, bank, account, holder, bankbook_path) on public.shop_payout_accounts to authenticated;

-- 손님 연결(customer_id)·예약 연결(booking_id)은 서버만 정한다
grant select on public.jobs to authenticated;
grant insert (id, shop_id, customer_phone, item, service, base_price, note, stage) on public.jobs to authenticated;
grant update (item, service, base_price, note, stage, updated_at) on public.jobs to authenticated;
grant select on public.job_photos to authenticated;
grant insert (id, job_id, kind, path) on public.job_photos to authenticated;
grant select on public.job_extras to authenticated;
grant insert (id, job_id, title, amount, reason, alt, photo_path, status) on public.job_extras to authenticated;
grant select on public.job_events to authenticated;
grant insert (job_id, text) on public.job_events to authenticated;
grant select on public.payments to authenticated;

grant select, insert, update, delete on public.shop_menu, public.shop_gallery, public.customer_notes to authenticated;
grant select, insert, delete on public.shop_blocks to authenticated;

grant select on public.bookings to authenticated;
grant insert (shop_id, menu_id, item, request, date, time) on public.bookings to authenticated;
grant update (status, proposed_date, proposed_time, reason) on public.bookings to authenticated;

grant select on public.reviews to authenticated;
grant insert (shop_id, job_id, customer_id, rating, text, photo_paths, service) on public.reviews to authenticated;
grant update (reply, reply_at, report_reason, report_at) on public.reviews to authenticated;

grant select on public.point_ledger, public.invite_codes, public.referrals, public.payment_orders, public.payouts to authenticated;
-- notify_queue · payout_sheet 는 서버(service role)만
