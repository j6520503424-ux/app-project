-- 회원 탈퇴. 앱스토어·플레이스토어는 앱 안에서 계정을 지울 수 있어야 심사를 통과한다.
--
-- 흐름: 앱 "회원 탈퇴" → 서버 함수 account-delete (로그인 확인) → delete_account(uid) 가 개인정보를 지우고
--       지울 파일 목록을 돌려줌 → 서버 함수가 파일을 지우고 로그인 계정을 soft delete (번호·메일은 Supabase 가 지움).
--
-- 남기는 것 (개인정보 처리방침 4조와 같음)
--   · 결제된 거래 기록(맡긴 일·결제·환불·정산·동의 기록): 전자상거래법에 따라 5년. 결제된 일의 손님 번호도 그 기록에 남는다.
--   · 결제되지 않은 일·지난 예약의 손님 번호는 알아볼 수 없는 값으로 바꾼다 (가게의 단골 수는 그대로 세어지게 같은 사람은 같은 값).
-- 지우는 것: 후기(사진 포함), 포인트, 초대 코드·초대 기록, 손님 메모, 알림 대기열, 사전 입점 신청,
--            사장님이면 정산 계좌·통장 사본·가게 사진·막은 시간, 가게는 문 닫음(검색·예약에서 빠짐).
-- 막는 것: 남은 예약, 진행 중인 일, 처리 중인 환불, 아직 정산받지 않은 금액이 있으면 탈퇴하지 않고 이유를 알려 준다.

alter table public.profiles add column deleted_at timestamptz;
alter table public.shops add column closed_at timestamptz;

-- 문 닫은 가게는 새 예약을 받지 않는다
create function public.bookings_shop_open() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if exists (select 1 from public.shops where id = new.shop_id and closed_at is not null) then
    raise exception '지금은 예약을 받지 않는 가게예요.';
  end if;
  return new;
end;
$$;
create trigger bookings_shop_open before insert on public.bookings
  for each row execute function public.bookings_shop_open();

-- 탈퇴할 수 없는 이유 (없으면 null). 앱이 버튼을 누르기 전에 미리 보여 줄 때도 쓴다.
create function public.account_delete_block(p_uid uuid) returns text
language plpgsql stable security definer set search_path = '' as $$
declare
  open_refund text[] := array['requested', 'redo', 'declined', 'review', 'approved', 'refunding', 'failed'];
  sid uuid;
begin
  -- 손님으로서
  if exists (select 1 from public.bookings where customer_id = p_uid and status in ('requested', 'proposed', 'confirmed')) then
    return '남은 예약이 있어요. 예약을 취소하거나 끝난 뒤에 탈퇴할 수 있어요.';
  end if;
  if exists (select 1 from public.jobs where customer_id = p_uid and stage < 4) then
    return '진행 중인 맡긴 일이 있어요. 찾아가신 뒤에 탈퇴할 수 있어요.';
  end if;
  if exists (select 1 from public.refunds where customer_id = p_uid and status = any (open_refund)) then
    return '처리 중인 환불 요청이 있어요. 끝난 뒤에 탈퇴할 수 있어요.';
  end if;
  -- 사장님으로서
  select id into sid from public.shops where owner_id = p_uid and closed_at is null;
  if sid is not null then
    if exists (select 1 from public.jobs where shop_id = sid and stage < 4) then
      return '진행 중인 일이 있어요. 모두 끝낸 뒤에 탈퇴할 수 있어요.';
    end if;
    if exists (select 1 from public.bookings where shop_id = sid and status in ('requested', 'proposed', 'confirmed')) then
      return '남은 손님 예약이 있어요. 예약을 끝내거나 취소한 뒤에 탈퇴할 수 있어요.';
    end if;
    if exists (select 1 from public.refunds r join public.jobs j on j.id = r.job_id where j.shop_id = sid and r.status = any (open_refund)) then
      return '답하지 않은 환불 요청이 있어요. 처리한 뒤에 탈퇴할 수 있어요.';
    end if;
    if exists (select 1 from public.payments pm join public.jobs j on j.id = pm.job_id where j.shop_id = sid and pm.payout_id is null)
       or exists (select 1 from public.refunds r join public.jobs j on j.id = r.job_id where j.shop_id = sid and r.status = 'refunded' and r.payout_id is null)
       or exists (select 1 from public.payouts where shop_id = sid and status <> 'paid') then
      return '아직 정산이 끝나지 않은 금액이 있어요. 마지막 정산이 들어온 뒤에 탈퇴할 수 있어요.';
    end if;
  end if;
  return null;
end;
$$;

-- 앱에서 미리 보기용 (본인 것만)
create function public.my_delete_block() returns text
language sql stable security definer set search_path = '' as $$
  select public.account_delete_block((select auth.uid()));
$$;

-- 개인정보를 지우고, 서버 함수가 지울 파일 목록을 돌려준다. service role 만 부른다.
create function public.delete_account(p_uid uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  why text;
  ph text;
  masked text;
  sid uuid;
  files jsonb := '[]'::jsonb;
begin
  if p_uid is null or not exists (select 1 from auth.users where id = p_uid) then
    raise exception '계정을 찾지 못했어요.';
  end if;
  why := public.account_delete_block(p_uid);
  if why is not null then raise exception '%', why; end if;

  select public.kr_phone(phone) into ph from auth.users where id = p_uid;
  ph := coalesce(ph, '');
  -- 알아볼 수 없는 값으로. 같은 사람은 같은 값이라 가게 단골 수는 그대로 세어진다.
  -- 숫자만 남기는 번호 정리 트리거를 지나도 그대로이고, 00 으로 시작해 실제 휴대폰 번호와 겹치지 않는다.
  masked := '00' || lpad((abs(hashtext('matgim:' || p_uid::text)::bigint) % 1000000000)::text, 9, '0');

  -- ── 손님 쪽 ──
  select files || coalesce(jsonb_agg(jsonb_build_object('bucket', 'review-photos', 'path', p)), '[]'::jsonb) into files
    from public.reviews r, unnest(r.photo_paths) p where r.customer_id = p_uid;
  delete from public.reviews where customer_id = p_uid;
  delete from public.point_ledger where user_id = p_uid;
  delete from public.referrals where invitee_id = p_uid or inviter_id = p_uid;
  delete from public.invite_codes where user_id = p_uid;
  update public.bookings set customer_phone = masked, request = '', item = '' where customer_id = p_uid;
  -- 결제된 일은 거래 기록으로 남기고, 결제되지 않은 일만 번호를 가린다
  update public.jobs j set customer_phone = masked
    where j.customer_id = p_uid and not exists (select 1 from public.payments pm where pm.job_id = j.id);
  if ph <> '' then
    update public.jobs j set customer_phone = masked
      where j.customer_id is null and j.customer_phone = ph and not exists (select 1 from public.payments pm where pm.job_id = j.id);
    delete from public.customer_notes where customer_phone = ph;
    delete from public.notify_queue where to_phone = ph;
    delete from public.preregistrations where phone = ph;
  end if;

  -- ── 사장님 쪽 ──
  select id into sid from public.shops where owner_id = p_uid;
  if sid is not null then
    select files || coalesce(jsonb_agg(jsonb_build_object('bucket', o.bucket_id, 'path', o.name)), '[]'::jsonb) into files
      from storage.objects o
      where o.bucket_id in ('owner-docs', 'shop-public') and (storage.foldername(o.name))[1] = p_uid::text;
    delete from public.preregistrations p using public.shops s where s.id = sid and p.phone = public.kr_phone(s.phone);
    delete from public.shop_payout_accounts where shop_id = sid;
    delete from public.customer_notes where shop_id = sid;
    delete from public.shop_blocks where shop_id = sid;
    delete from public.shop_gallery where shop_id = sid;
    update public.shops set closed_at = coalesce(closed_at, now()), phone = '', owner_name = '', address_detail = '',
      intro = '', notice = '', cover_path = null, logo_path = null, booking_auto = false
      where id = sid;
  end if;

  update public.profiles set roles = '{}', deleted_at = now() where id = p_uid;
  return jsonb_build_object('files', files);
end;
$$;

revoke all on function public.account_delete_block(uuid) from public, anon, authenticated;
revoke all on function public.delete_account(uuid) from public, anon, authenticated;
revoke all on function public.my_delete_block() from public, anon;
grant execute on function public.my_delete_block() to authenticated;
grant execute on function public.account_delete_block(uuid) to service_role;
grant execute on function public.delete_account(uuid) to service_role;
