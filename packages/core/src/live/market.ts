import * as Linking from 'expo-linking';
import * as WebBrowser from 'expo-web-browser';
import { Platform } from 'react-native';

import type { Booking } from '../biz/booking';
import type { QuoteRequest } from '../biz/quote';
import type { Review } from '../biz/reviews';
import { newId } from '../id';
import type { Invite } from '../market/invite';
import type { PointLine } from '../market/points';
import type { MarketData, MarketShop } from '../market/seed';
import { createFiles, kickNotify } from './files';
import { check, JOB_SELECT, SHOP_SELECT, toBooking, toJobs, toQuotes, toReview, toShop, type BlockRow, type BookingRow, type JobRow, type QuoteRow, type ReviewRow, type Sb, type ShopRow } from './rows';

export type PayMethod = 'card' | 'bank' | 'phone';

/** 서버에서 불러온 것 (찜·최근 본·검색어·지역처럼 폰에만 두는 것은 빼고) */
export type MarketServerData = Pick<MarketData, 'shops' | 'jobs' | 'pointLog' | 'invitedBy' | 'invites' | 'reported' | 'blocked' | 'quotes'> & { inviteCode: string };

/**
 * 손님 앱 서버 연결. MarketProvider 에 backend 로 넘기면 시연 데이터 대신 이것을 쓴다.
 * 금액·포인트·예약 규칙은 서버가 다시 확인한다 (앱 계산은 보여 주기용).
 */
export interface MarketBackend {
  refreshMs: number;
  load(me: string): Promise<MarketServerData>;
  book(x: { shopId: string; menuId: string; date: string; time: string; item: string; request: string }): Promise<string>;
  reschedule(id: string, date: string, time: string): Promise<void>;
  walkIn(x: { shopId: string; menuId: string; item: string; request: string }): Promise<string>;
  dropWalkIn(jobId: string): Promise<void>;
  cancelBooking(id: string, reason: string): Promise<void>;
  answerProposal(b: Booking, ok: boolean): Promise<void>;
  answerExtra(extraId: string, ok: boolean): Promise<void>;
  /** 결제창을 연다. 웹은 이 페이지를 떠났다가 돌아온다 (redirected) */
  pay(jobId: string, points: number, method: PayMethod): Promise<{ ok: boolean; message?: string; redirected?: boolean }>;
  writeReview(x: { shopId: string; jobId: string; service: string; rating: Review['rating']; text: string; photos: string[] }): Promise<void>;
  enterInvite(code: string): Promise<void>;
  requestRefund(jobId: string, x: { reason: string; detail: string; amount: number; photoUri?: string }): Promise<void>;
  replyRefund(refundId: string, action: 'accept' | 'escalate' | 'withdraw'): Promise<void>;
  /** 남의 후기 신고 (나에게는 바로 안 보이고, 맡김이 보고 모두에게 가릴지 정한다) */
  reportReview(reviewId: string, reason: string): Promise<void>;
  /** 후기 쓴 사람 차단 · 풀기 */
  block(authorId: string, label: string): Promise<void>;
  unblock(authorId: string): Promise<void>;
  /** 견적 요청 (사진은 quote-photos/<나>/ 에 올린다) · 수락(맡은 일 id) · 거두기 */
  requestQuote(shopId: string, x: QuoteRequest): Promise<string>;
  acceptQuote(quoteId: string): Promise<string>;
  closeQuote(quoteId: string, reason: string): Promise<void>;
}

/** 서버 함수 오류에서 한국어 메시지 꺼내기 */
async function fnMessage(error: unknown, fallback: string) {
  const ctx = (error as { context?: { json?: () => Promise<{ message?: string }> } })?.context;
  try {
    const j = await ctx?.json?.();
    if (j?.message) return j.message;
  } catch {
    /* 본문 없음 */
  }
  return fallback;
}

export function createSupabaseMarket(sb: Sb): MarketBackend {
  const files = createFiles(sb);
  let claimed = false;
  const uidOf = async () => {
    const { data } = await sb.auth.getSession();
    const id = data.session?.user.id;
    if (!id) throw new Error('다시 로그인해 주세요.');
    return id;
  };

  return {
    refreshMs: 20000,

    async load(me) {
      const uid = await uidOf();
      // 가게가 번호로 접수해 둔 일을 내 계정에 붙인다 (로그인하고 처음 한 번)
      if (!claimed) {
        claimed = true;
        await sb.rpc('claim_my_jobs');
      }
      const [shopsR, reviewsR, statsR, busyR, blocksR, jobsR, myBR, ledgerR, codeR, invR, refR, repR, ubR, quoteR] = await Promise.all([
        sb.from('shops').select(SHOP_SELECT).limit(2000),
        sb.from('reviews').select('*').order('created_at', { ascending: false }).limit(3000),
        sb.rpc('all_shop_stats'),
        sb.rpc('market_busy'),
        sb.rpc('market_blocks'),
        sb.from('jobs').select(JOB_SELECT).eq('customer_id', uid).order('created_at', { ascending: false }).limit(300),
        sb.from('bookings').select('*').eq('customer_id', uid).order('date', { ascending: false }).limit(300),
        sb.from('point_ledger').select('*').eq('user_id', uid).order('at', { ascending: false }).limit(1000),
        sb.rpc('my_invite_code'),
        sb.rpc('my_invites'),
        sb.from('referrals').select('code, created_at').eq('invitee_id', uid).maybeSingle(),
        sb.from('review_reports').select('review_id').eq('reporter_id', uid).limit(1000),
        sb.from('user_blocks').select('blocked_id, label, created_at').eq('blocker_id', uid).limit(1000),
        sb.from('quotes').select('*').eq('customer_id', uid).order('created_at', { ascending: false }).limit(200),
      ]);
      const jobRows = check(jobsR) as unknown as JobRow[];
      // 문 닫은(탈퇴한) 가게는 목록에서 빼되, 내가 맡겼던 가게는 지난 기록을 보여 주려고 남긴다
      const usedShops = new Set(jobRows.map((j) => j.shop_id));
      const shopRows = (check(shopsR) as unknown as (ShopRow & { closed_at?: string | null })[]).filter((r) => !r.closed_at || usedShops.has(r.id));
      const reviews = (check(reviewsR) as ReviewRow[]).map((r) => toReview(r, files, r.customer_id === uid ? me : ''));
      const stats = new Map((check(statsR) as { shop_id: string; regulars: number; reviews: number }[]).map((x) => [x.shop_id, { regulars: x.regulars, reviews: x.reviews }]));
      const mine = (check(myBR) as BookingRow[]).map((b) => toBooking(b, me));
      const mineIds = new Set(mine.map((b) => b.id));
      const busy = (check(busyR) as BookingRow[]).filter((b) => !mineIds.has(b.id)).map((b) => toBooking(b, ''));
      const blocks = check(blocksR) as BlockRow[];

      const shops: MarketShop[] = shopRows.map((r) => ({
        shop: toShop(r, files, blocks.filter((k) => k.shop_id === r.id)),
        reviews: reviews.filter((x) => x.shopId === r.id),
        bookings: [...mine, ...busy].filter((b) => b.shopId === r.id),
        stats: stats.get(r.id) ?? { regulars: 0, reviews: 0 },
      }));

      const jobs = await toJobs(jobRows, files, me);
      type Ledger = { kind: string; text: string; amount: number; at: string; available_at: string | null; expires_at: string | null };
      // 기간이 지나 사라진 것은 앱이 내역으로 계산해 보여 주므로 서버의 '사라짐' 줄은 뺀다
      const pointLog: PointLine[] = (check(ledgerR) as Ledger[])
        .filter((l) => l.kind !== 'expire')
        .map((l) => ({ at: l.at, text: l.text, amount: l.amount, availableAt: l.available_at ?? undefined, expiresAt: l.expires_at ?? undefined }));
      const invites: Invite[] = ((check(invR) as { phone: string; joined_at: string; paid_at: string | null; capped: boolean }[]) ?? []).map((x) => ({
        phone: x.phone, joinedAt: x.joined_at, paidAt: x.paid_at ?? undefined, capped: x.capped || undefined,
      }));
      const ref = refR.data as { code: string; created_at: string } | null;
      const reported = (check(repR) as { review_id: string }[]).map((x) => x.review_id);
      const blocked = (check(ubR) as { blocked_id: string; label: string; created_at: string }[]).map((x) => ({ id: x.blocked_id, label: x.label, at: x.created_at }));
      const quotes = await toQuotes(check(quoteR) as QuoteRow[], files, me);
      return { shops, jobs, pointLog, invites, reported, blocked, quotes, invitedBy: ref ? { code: ref.code, at: ref.created_at } : undefined, inviteCode: (codeR.data as string) ?? '' };
    },

    async book(x) {
      const row = check(
        await sb.from('bookings').insert({ shop_id: x.shopId, menu_id: x.menuId, item: x.item.trim(), request: x.request.trim(), date: x.date, time: x.time }).select('id').single(),
      ) as { id: string };
      kickNotify(sb);
      return row.id;
    },
    async walkIn(x) {
      return check(await sb.rpc('walk_in', { p_shop: x.shopId, p_menu: x.menuId, p_item: x.item, p_request: x.request })) as string;
    },
    async dropWalkIn(jobId) {
      check(await sb.rpc('drop_walk_in', { p_job: jobId }));
    },
    async reschedule(id, date, time) {
      check(await sb.rpc('reschedule_booking', { p_booking: id, p_date: date, p_time: time }));
      kickNotify(sb);
    },
    async cancelBooking(id, reason) {
      check(await sb.from('bookings').update({ status: 'cancelled', reason: reason.slice(0, 60) }).eq('id', id));
      kickNotify(sb);
    },
    async answerProposal(b, ok) {
      // 받아들임: 제안 시간 그대로 확정 · 거절: 확정에서 온 제안이면 원래 시간, 새 요청이면 취소
      const patch = ok
        ? { status: 'confirmed' }
        : b.fromConfirmed
          ? { status: 'confirmed', proposed_date: null, proposed_time: null }
          : { status: 'cancelled', reason: '바뀐 시간이 안 맞아요' };
      check(await sb.from('bookings').update(patch).eq('id', b.id));
      kickNotify(sb);
    },
    async answerExtra(extraId, ok) {
      check(await sb.rpc('answer_extra', { p_extra: extraId, p_ok: ok }));
      kickNotify(sb);
    },

    async pay(jobId, points, method) {
      const web = Platform.OS === 'web' && typeof window !== 'undefined';
      const returnUrl = web ? `${window.location.origin}/pay/${jobId}` : Linking.createURL('pay/done');
      const { data, error } = await sb.functions.invoke('pay-start', { body: { jobId, points, returnUrl, method } });
      if (error || !data?.url) return { ok: false, message: await fnMessage(error, '결제창을 열지 못했어요. 잠시 뒤에 다시 해 주세요.') };
      if (web) {
        window.location.assign(data.url as string);
        return { ok: true, redirected: true };
      }
      const r = await WebBrowser.openAuthSessionAsync(data.url as string, returnUrl);
      if (r.type !== 'success') return { ok: false, message: '결제를 마치지 않았어요.' };
      const q = new URL(r.url).searchParams;
      return q.get('ok') === '1' ? { ok: true } : { ok: false, message: q.get('msg') || '결제하지 못했어요.' };
    },

    async writeReview(x) {
      const uid = await uidOf();
      const photo_paths: string[] = [];
      for (const uri of x.photos.slice(0, 5)) photo_paths.push(await files.put('review-photos', `${uid}/${newId()}`, uri));
      check(
        await sb.from('reviews').insert({ shop_id: x.shopId, job_id: x.jobId, customer_id: uid, rating: x.rating, text: x.text.trim(), photo_paths, service: x.service }),
      );
    },

    async enterInvite(code) {
      check(await sb.rpc('use_invite_code', { c: code }));
    },

    async requestRefund(jobId, x) {
      let photo: string | null = null;
      if (x.photoUri) {
        // 사진: job-photos/<가게>/<일>/refund-… (그 가게 사장님과 나만 봐요)
        const j = check(await sb.from('jobs').select('shop_id').eq('id', jobId).single()) as { shop_id: string };
        photo = await files.put('job-photos', `${j.shop_id}/${jobId}/refund-${newId()}`, x.photoUri);
      }
      check(await sb.rpc('request_refund', { p_job: jobId, p_reason: x.reason, p_detail: x.detail.trim(), p_amount: x.amount, p_photo: photo }));
      kickNotify(sb);
    },
    async replyRefund(refundId, action) {
      check(await sb.rpc('reply_refund', { p_refund: refundId, p_action: action }));
      kickNotify(sb);
    },
    async reportReview(reviewId, reason) {
      const { error } = await sb.from('review_reports').insert({ review_id: reviewId, reason: reason.slice(0, 100) });
      // 같은 후기를 두 번 신고하면 이미 된 것으로 본다
      if (error && error.code !== '23505') throw new Error('신고하지 못했어요. 잠시 뒤 다시 해 주세요.');
    },
    async block(authorId, label) {
      const { error } = await sb.from('user_blocks').insert({ blocked_id: authorId, label: label.slice(0, 40) });
      if (error && error.code !== '23505') throw new Error('차단하지 못했어요. 잠시 뒤 다시 해 주세요.');
    },
    async unblock(authorId) {
      check(await sb.from('user_blocks').delete().eq('blocked_id', authorId));
    },
    async requestQuote(shopId, x) {
      const uid = await uidOf();
      const photos: string[] = [];
      for (const uri of x.photos.slice(0, 6)) photos.push(await files.put('quote-photos', `${uid}/${newId()}`, uri));
      const row = check(
        await sb
          .from('quotes')
          .insert({ shop_id: shopId, title: x.title.trim(), area: x.area.trim(), detail: x.detail.trim(), want_date: x.wantDate || null, photos })
          .select('id')
          .single(),
      ) as { id: string };
      kickNotify(sb);
      return row.id;
    },
    async acceptQuote(quoteId) {
      const id = check(await sb.rpc('quote_accept', { p_quote: quoteId })) as string;
      kickNotify(sb);
      return id;
    },
    async closeQuote(quoteId, reason) {
      check(await sb.rpc('quote_close', { p_quote: quoteId, p_reason: reason.trim() }));
      kickNotify(sb);
    },
  };
}
