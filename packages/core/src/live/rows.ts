import type { SupabaseClient } from '@supabase/supabase-js';

import { DEFAULT_RULES, type Block, type Booking, type BookingStatus } from '../biz/booking';
import type { IndustryId } from '../biz/industries';
import { emptyProfile, type DayHours, type ShopProfile } from '../biz/profile';
import type { Quote, QuoteLine, QuoteStatus } from '../biz/quote';
import type { Review } from '../biz/reviews';
import type { Extra, Job, Payment, Photo, Refund, Shop, Stage } from '../biz/types';
import type { Files } from './files';

/** 서버 표 한 줄 모양 (supabase/migrations 와 같은 이름) */
export type ShopRow = {
  id: string; owner_id: string; industry: string; name: string; phone: string; address: string; address_detail: string;
  biz_no: string; owner_name: string; created_at: string; intro: string; tags: string[]; notice: string; hours: DayHours[];
  cover_path: string | null; logo_path: string | null; booking_slot: number; booking_capacity: number; booking_days: number;
  booking_break_from: string | null; booking_break_to: string | null; booking_reply_hours: number;
  booking_remind_day_before: boolean; booking_remind_hour_before: boolean; booking_noshow_guard: boolean;
  lat?: number | null; lng?: number | null; quote_on?: boolean | null;
  booking_seats?: { id: string; name: string; count: number; day_cap?: number | null }[] | null; booking_buffer?: number | null;
  shop_menu?: { id: string; name: string; price: number; price_from: boolean; minutes: number; note: string; sort: number; seat?: string | null; drop_off?: boolean | null; ready_days?: number | null }[];
  shop_gallery?: { id: string; path: string; caption: string; sort: number }[];
  shop_payout_accounts?: { bank: string; account: string; holder: string; bankbook_path: string | null; verified_at?: string | null } | { bank: string; account: string; holder: string; bankbook_path: string | null; verified_at?: string | null }[] | null;
};
export type BlockRow = { id: string; shop_id?: string; date: string; from_time: string | null; to_time: string | null; reason?: string };
export type BookingRow = {
  id: string; shop_id: string; customer_phone?: string; menu_id?: string | null; service?: string; price?: number; price_from?: boolean; minutes: number;
  item?: string; request?: string; date: string; time: string; status: string; proposed_date: string | null; proposed_time: string | null;
  reason?: string | null; cancelled_by?: string | null; from_confirmed?: boolean; job_id?: string | null; created_at?: string; updated_at?: string;
  seat?: string | null; drop_off?: boolean | null; ready_days?: number | null; count_only?: boolean | null;
};
export type JobRow = {
  id: string; shop_id: string; customer_phone: string; item: string; service: string; base_price: number; note: string; stage: number;
  booking_id: string | null; quote_id?: string | null; created_at: string; updated_at: string; walk_in?: boolean; minutes?: number; ready_by?: string | null;
  closed_offline_at?: string | null; pay_reminds?: number; pay_reminded_at?: string | null;
  job_photos?: { id: string; kind: Photo['kind']; path: string; created_at: string }[];
  job_extras?: { id: string; title: string; amount: number; reason: string; alt: string; photo_path: string | null; status: Extra['status']; requested_at: string; decided_at: string | null }[];
  job_events?: { id: number; text: string; created_at: string }[];
  payments?: PaymentRow | PaymentRow[] | null;
  refunds?: RefundRow[];
};
type PaymentRow = {
  total: number; rate: number | string; fee: number; payout: number; paid_at: string; payout_on: string; used_points: number; method: string | null;
  refunded?: number; cash_refunded?: number;
};
type RefundRow = {
  id: string; opened_by: Refund['openedBy']; reason: string; detail: string; photo: string | null; asked: number; amount: number | null; answer: string | null; status: Refund['status'];
  requested_at: string; answered_at: string | null; refunded_at: string | null; cash: number | null; points: number | null;
  fee_back: number | null; payout_back: number | null; payout_on: string | null;
};
export type ReviewRow = {
  id: string; shop_id: string; job_id: string; customer_id: string; rating: number; text: string; photo_paths: string[]; service: string; created_at: string;
  reply: string | null; reply_at: string | null; report_reason: string | null; report_at: string | null; report_status: 'pending' | 'hidden' | 'kept' | null; points?: number; author_tail?: string;
  jobs?: { customer_phone: string } | null;
};

export const SHOP_SELECT = '*, shop_menu(*), shop_gallery(*)';
export const JOB_SELECT = '*, job_photos(*), job_extras(*), job_events(*), payments(*), refunds(*)';

const hm = (t: string | null | undefined) => (t ? t.slice(0, 5) : '');
const one = <T,>(v: T | T[] | null | undefined): T | undefined => (Array.isArray(v) ? v[0] : (v ?? undefined));

export function toShop(r: ShopRow, files: Files, blocks: BlockRow[] = []): Shop {
  const url = (p: string | null | undefined) => (p ? files.urlNow('shop-public', p) : undefined);
  const acc = one(r.shop_payout_accounts);
  const base = emptyProfile();
  const profile: ShopProfile = {
    coverUri: url(r.cover_path),
    logoUri: url(r.logo_path),
    intro: r.intro ?? '',
    tags: r.tags ?? [],
    hours: Array.isArray(r.hours) && r.hours.length === 7 ? r.hours : base.hours,
    menu: [...(r.shop_menu ?? [])]
      .sort((a, b) => a.sort - b.sort)
      .map((m) => ({
        id: m.id, name: m.name, price: m.price, from: m.price_from, minutes: m.minutes, note: m.note,
        ...(m.seat ? { seat: m.seat } : {}), ...(m.drop_off ? { drop: true, readyDays: m.ready_days || undefined } : {}),
      })),
    gallery: [...(r.shop_gallery ?? [])].sort((a, b) => a.sort - b.sort).map((g) => ({ id: g.id, uri: url(g.path) ?? '', caption: g.caption })),
    notice: r.notice ?? '',
    booking: {
      ...DEFAULT_RULES,
      auto: true,
      slot: r.booking_slot,
      capacity: r.booking_capacity,
      seats: Array.isArray(r.booking_seats) && r.booking_seats.length ? r.booking_seats.map((x) => ({ id: x.id, name: x.name, count: x.count, ...(x.day_cap ? { dayCap: x.day_cap } : {}) })) : undefined,
      buffer: r.booking_buffer ?? 0,
      days: r.booking_days,
      breakFrom: hm(r.booking_break_from),
      breakTo: hm(r.booking_break_to),
      replyHours: r.booking_reply_hours,
      remindDayBefore: r.booking_remind_day_before,
      remindHourBefore: r.booking_remind_hour_before,
      noshowGuard: r.booking_noshow_guard,
    },
    blocks: blocks.map(toBlock).sort((p, q) => (p.date + p.from).localeCompare(q.date + q.from)),
    ...(r.quote_on != null ? { quote: r.quote_on } : {}),
  };
  return {
    id: r.id,
    ownerId: r.owner_id,
    industry: r.industry as IndustryId,
    name: r.name,
    phone: r.phone,
    address: r.address,
    addressDetail: r.address_detail,
    bizNo: r.biz_no,
    ownerName: r.owner_name,
    bankAccount: acc ? { bank: acc.bank, account: acc.account, holder: acc.holder, verifiedAt: acc.verified_at ?? undefined } : { bank: '', account: '', holder: '' },
    profile,
    createdAt: r.created_at,
    ...(r.lat != null && r.lng != null ? { lat: r.lat, lng: r.lng } : {}),
  };
}

export const toBlock = (k: BlockRow): Block => ({ id: k.id, date: k.date, from: hm(k.from_time), to: hm(k.to_time), reason: k.reason ?? '' });

export function toBooking(r: BookingRow, phone?: string): Booking {
  return {
    id: r.id,
    shopId: r.shop_id,
    customerPhone: phone ?? r.customer_phone ?? '',
    menuId: r.menu_id ?? undefined,
    service: r.service ?? '',
    price: r.price ?? 0,
    from: !!r.price_from,
    minutes: r.minutes,
    ...(r.seat ? { seat: r.seat } : {}),
    ...(r.drop_off ? { drop: true, readyDays: r.ready_days || undefined } : {}),
    ...(r.count_only ? { countOnly: true } : {}),
    item: r.item ?? '',
    request: r.request ?? '',
    date: r.date,
    time: hm(r.time),
    status: r.status as BookingStatus,
    proposed: r.proposed_date && r.proposed_time ? { date: r.proposed_date, time: hm(r.proposed_time) } : undefined,
    reason: r.reason ?? undefined,
    cancelledBy: (r.cancelled_by as Booking['cancelledBy']) ?? undefined,
    fromConfirmed: r.from_confirmed || undefined,
    jobId: r.job_id ?? undefined,
    createdAt: r.created_at ?? '',
    updatedAt: r.updated_at ?? '',
  };
}

/** 맡은 일 여러 건: 사진 주소를 한 번에 받아서 바꾼다 */
export async function toJobs(rows: JobRow[], files: Files, phone?: string): Promise<Job[]> {
  const paths = rows.flatMap((r) => [...(r.job_photos ?? []).map((p) => p.path), ...(r.job_extras ?? []).map((x) => x.photo_path), ...(r.refunds ?? []).map((x) => x.photo)]);
  const url = await files.urls('job-photos', paths);
  return rows.map((r) => {
    const p = one(r.payments);
    const payment: Payment | undefined = p
      ? {
          total: p.total, rate: Number(p.rate), fee: p.fee, payout: p.payout, paidAt: p.paid_at, payoutOn: p.payout_on, usedPoints: p.used_points || undefined,
          method: p.method ?? undefined, refunded: p.refunded || undefined, cashRefunded: p.cash_refunded || undefined,
        }
      : undefined;
    const refunds: Refund[] = [...(r.refunds ?? [])]
      .sort((a, b) => a.requested_at.localeCompare(b.requested_at))
      .map((x) => ({
        id: x.id, openedBy: x.opened_by, reason: x.reason, detail: x.detail, photoUri: x.photo ? url[x.photo] : undefined, asked: x.asked, amount: x.amount ?? undefined, answer: x.answer ?? undefined,
        status: x.status, requestedAt: x.requested_at, answeredAt: x.answered_at ?? undefined, refundedAt: x.refunded_at ?? undefined,
        cash: x.cash ?? undefined, points: x.points ?? undefined, feeBack: x.fee_back ?? undefined, payoutBack: x.payout_back ?? undefined, payoutOn: x.payout_on ?? undefined,
      }));
    return {
      id: r.id,
      shopId: r.shop_id,
      customerPhone: phone ?? r.customer_phone,
      item: r.item,
      service: r.service,
      basePrice: r.base_price,
      note: r.note,
      stage: r.stage as Stage,
      photos: [...(r.job_photos ?? [])]
        .sort((a, b) => a.created_at.localeCompare(b.created_at))
        .filter((x) => url[x.path])
        .map((x) => ({ id: x.id, uri: url[x.path], kind: x.kind, at: x.created_at })),
      extras: [...(r.job_extras ?? [])]
        .sort((a, b) => a.requested_at.localeCompare(b.requested_at))
        .map((x) => ({
          id: x.id, title: x.title, amount: x.amount, reason: x.reason, alt: x.alt, photoUri: x.photo_path ? url[x.photo_path] : undefined,
          status: x.status, requestedAt: x.requested_at, decidedAt: x.decided_at ?? undefined,
        })),
      events: [...(r.job_events ?? [])].sort((a, b) => a.id - b.id).map((e) => ({ at: e.created_at, text: e.text })),
      payment,
      refunds: refunds.length ? refunds : undefined,
      bookingId: r.booking_id ?? undefined,
      ...(r.quote_id ? { quoteId: r.quote_id } : {}),
      walkIn: r.walk_in || undefined,
      minutes: r.minutes || undefined,
      readyBy: r.ready_by || undefined,
      offlineAt: r.closed_offline_at ?? undefined,
      payReminds: r.pay_reminds || undefined,
      payRemindedAt: r.pay_reminded_at ?? undefined,
      createdAt: r.created_at,
      updatedAt: r.updated_at,
    };
  });
}

export function toReview(r: ReviewRow, files: Files, phone?: string): Review {
  const url = (p: string) => files.urlNow('review-photos', p);
  return {
    id: r.id,
    shopId: r.shop_id,
    jobId: r.job_id,
    customerPhone: phone ?? r.jobs?.customer_phone ?? '',
    rating: Math.min(5, Math.max(1, r.rating)) as Review['rating'],
    text: r.text,
    photos: (r.photo_paths ?? []).map(url).filter(Boolean),
    service: r.service,
    createdAt: r.created_at,
    reply: r.reply ? { text: r.reply, at: r.reply_at ?? r.created_at } : undefined,
    report: r.report_reason ? { reason: r.report_reason, at: r.report_at ?? r.created_at, status: r.report_status ?? 'pending' } : undefined,
    points: r.points || undefined,
    authorId: r.customer_id,
    authorTail: r.author_tail || undefined,
  };
}

/** Supabase 오류를 화면에 보일 말로. DB 함수가 낸 한국어 메시지는 그대로. */
export type QuoteRow = {
  id: string; shop_id: string; customer_phone: string; title: string; area: string; detail: string; want_date: string | null; photos: string[] | null;
  status: QuoteStatus; visit_date: string | null; visit_time: string | null; visit_note: string | null; items: QuoteLine[] | null; total: number | null;
  start_date: string | null; days: number | null; valid_until: string | null; note: string | null; quoted_at: string | null; job_id: string | null;
  closed_by: 'customer' | 'owner' | null; reason: string | null; created_at: string; updated_at: string;
};

/** 견적 표 → 앱 모양. 사진은 비공개 버킷이라 서명 주소로 바꾼다. phone: 손님 앱이면 내 번호 */
export async function toQuotes(rows: QuoteRow[], files: Files, phone?: string): Promise<Quote[]> {
  const url = await files.urls('quote-photos', rows.flatMap((r) => r.photos ?? []));
  return rows.map((r) => ({
    id: r.id, shopId: r.shop_id, customerPhone: phone ?? r.customer_phone, title: r.title, area: r.area ?? '', detail: r.detail ?? '',
    wantDate: r.want_date ?? '', photos: (r.photos ?? []).map((p) => url[p]).filter(Boolean), status: r.status,
    ...(r.visit_date ? { visit: { date: r.visit_date, time: hm(r.visit_time), note: r.visit_note ?? '' } } : {}),
    items: Array.isArray(r.items) ? r.items : [], total: r.total ?? undefined, startDate: r.start_date ?? undefined, days: r.days ?? undefined,
    validUntil: r.valid_until ?? undefined, note: r.note || undefined, quotedAt: r.quoted_at ?? undefined, jobId: r.job_id ?? undefined,
    closedBy: r.closed_by ?? undefined, reason: r.reason || undefined, createdAt: r.created_at, updatedAt: r.updated_at,
  }));
}

export function check<T>(res: { data: T; error: { message: string } | null }): T {
  if (res.error) {
    const m = res.error.message || '';
    throw new Error(/[가-힣]/.test(m) ? m : '잠깐 문제가 생겼어요. 인터넷 연결을 확인하고 다시 해 주세요.');
  }
  return res.data;
}

export type Sb = SupabaseClient;
