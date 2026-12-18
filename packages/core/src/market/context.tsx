import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { AppState } from 'react-native';

import { isActive, isPast, NOSHOW_LIMIT, seatFields, slotsFor, jobHolds, type Booking } from '../biz/booking';
import { DEMO_KITS } from '../biz/demo-kits';
import { acceptEvent, applyDraft, checkRequest, quoteOn, quoteOpen, quoteView, QUOTE_RULES, type Quote, type QuoteRequest } from '../biz/quote';
import { demoQuoteLines } from '../biz/seed';
import { addDaysYmd, ymd } from '../biz/booking';
import { industryOf } from '../biz/industries';
import { won } from '../biz/money';
import { withDefaults } from '../biz/profile';
import { authorLabel, authorOf, reviewPointsFor, type BlockedUser, type Review } from '../biz/reviews';
import { BANNED_MESSAGE, hasBannedWords, josa } from '../biz/words';
import { openRefund, refundBlock, REFUND_RULES, refundLeft, settleRefund } from '../biz/refund';
import { payoutDate, statsOf, tierOf } from '../biz/tier';
import { canDropWalkIn, pendingExtra, totalOf, type Extra, type Job, type Refund, type Stage } from '../biz/types';
import { newId } from '../id';
import type { MarketBackend, PayMethod } from '../live/market';
import { storage } from '../storage';
import { demoPhotoSet } from './photos';
import { cleanCode, INVITE_RULES, inviteCodeOf, isCodeShape, rewardedThisMonth, type Invite } from './invite';
import { earnLine, maxPointsFor, pointState, vestAt, type PointState } from './points';
import { MARKET_VERSION, marketSeed, type MarketData, type MarketShop, type PointLine } from './seed';

const uid = newId;
const now = () => new Date().toISOString();
const KEY = (me: string) => `matgim-market:${me}`;
/** 실제 서버를 쓸 때 폰에만 두는 것 (지역·찜·최근 본·검색어·알림 읽음) */
const PREFS = (me: string) => `matgim-market-prefs:${me}`;
type Prefs = Pick<MarketData, 'region' | 'likes' | 'recent' | 'searches' | 'seenAt'>;
const prefsOf = (d: MarketData): Prefs => ({ region: d.region, likes: d.likes, recent: d.recent, searches: d.searches, seenAt: d.seenAt });
const METHOD_ID: Record<string, PayMethod> = { 카드: 'card', 계좌이체: 'bank', '휴대폰 결제': 'phone' };

export type WalkInInput = { shopId: string; menuId: string; item: string; request: string };
export type BookInput = { shopId: string; menuId: string; date: string; time: string; item: string; request: string };

type Market = {
  ready: boolean;
  me: string;
  region: string;
  setRegion: (r: string) => Promise<void>;
  shops: MarketShop[];
  shopOf: (id: string | undefined) => MarketShop | undefined;
  /** 내가 맡긴 일 · 내 예약 · 내가 쓴 후기 */
  jobs: Job[];
  bookings: Booking[];
  reviews: Review[];
  /** 지금 쓸 수 있는 포인트 */
  points: number;
  /** 적립 예정·곧 사라질 포인트 */
  pointInfo: PointState;
  pointLog: PointLine[];
  likes: string[];
  recent: string[];
  searches: string[];
  seenAt: string;
  toggleLike: (shopId: string) => Promise<boolean>;
  viewShop: (shopId: string) => Promise<void>;
  addSearch: (q: string) => Promise<void>;
  clearSearches: () => Promise<void>;
  markSeen: () => Promise<void>;
  book: (x: BookInput) => Promise<Booking>;
  /** 내가 예약 시간을 바꾼다. 사장님이 다시 확인한다 (바로 확정 가게면 바로 확정) */
  reschedule: (id: string, date: string, time: string) => Promise<Booking>;
  cancelBooking: (id: string, reason: string) => Promise<void>;
  /** 예약 없이 가게에 와서 가게 QR로 바로 접수. 같은 가게에 맡기 전 접수가 있으면 그것을 돌려준다 */
  walkIn: (x: WalkInInput) => Promise<Job>;
  /** 가게 QR 접수를 사장님이 맡기 전에 취소 */
  dropWalkIn: (jobId: string) => Promise<void>;
  /** 사장님이 바꾸자고 한 시간에 답 */
  answerProposal: (id: string, ok: boolean) => Promise<void>;
  /** 추가 작업 동의 · 거절 (실제로는 문자 인증 뒤 서버가 바꾼다) */
  answerExtra: (jobId: string, extraId: string, ok: boolean) => Promise<void>;
  /** 결제 (실제로는 결제대행사 웹훅이 바꾼다) */
  pay: (jobId: string, opt: { points: number; method: string }) => Promise<void>;
  writeReview: (jobId: string, x: { rating: Review['rating']; text: string; photos: string[] }) => Promise<Review>;
  /** 내가 신고한 후기 id · 내가 차단한 사람 (이 후기들은 shops·shopOf 에서 빠져 있다) */
  reported: string[];
  blocked: BlockedUser[];
  /** 남의 후기 신고. 나에게는 바로 안 보이고, 맡김이 보고 모두에게 가릴지 정한다 */
  reportReview: (review: Review, reason: string) => Promise<void>;
  /** 이 후기를 쓴 사람 차단: 그 사람 후기가 나에게 안 보인다 */
  blockAuthor: (review: Review) => Promise<void>;
  unblock: (id: string) => Promise<void>;
  /** 환불 요청 (결제 3개월 안, 진행 중인 요청이 없을 때) */
  requestRefund: (jobId: string, x: { reason: string; detail: string; amount: number; photoUri?: string }) => Promise<void>;
  /** 가게 답에: 받아들임 · 맡김 조정 요청 · (가게가 답하기 전) 요청 거두기 */
  replyRefund: (jobId: string, action: 'accept' | 'escalate' | 'withdraw') => Promise<void>;
  /** 내 견적 요청 (최근이 앞) */
  quotes: Quote[];
  /** 견적 요청 (견적 받는 가게에, 같은 가게에는 답을 기다리는 요청 하나만) */
  requestQuote: (shopId: string, x: QuoteRequest) => Promise<Quote>;
  /** 받은 견적 수락 → 맡긴 일이 생긴다 */
  acceptQuote: (id: string) => Promise<Job>;
  /** 요청 거두기 · 받은 견적 거절 */
  cancelQuote: (id: string, reason: string) => Promise<void>;
  /** 내 초대 코드 */
  inviteCode: string;
  /** 내가 넣은 초대 코드 */
  invitedBy?: { code: string; at: string };
  /** 내가 초대한 친구 */
  invites: Invite[];
  /** 초대 코드를 넣을 수 없는 까닭 (넣을 수 있으면 '') */
  inviteBlock: string;
  /** 친구 초대 코드 넣기 (첫 결제 전에만) */
  enterInvite: (code: string) => Promise<void>;
  /** 실제 서버에 붙어 있으면 true (시연 버튼을 숨긴다) */
  live: boolean;
  /** 서버에서 다시 불러오기 */
  refresh: () => Promise<void>;
  /** 시연: 사장님 쪽에서 일어나는 일 */
  demo: {
    accept: (bookingId: string) => Promise<void>;
    arrive: (bookingId: string) => Promise<Job>;
    advance: (jobId: string) => Promise<void>;
    askExtra: (jobId: string) => Promise<void>;
    reset: () => Promise<void>;
    /** 내가 초대한 친구가 가입함 */
    friendJoins: () => Promise<void>;
    /** 가입한 친구가 첫 결제를 함 → 나도 1,000P (7일 뒤) */
    friendPays: () => Promise<void>;
    /** 사장님이 환불 요청에 답함: 환불 · 다시 작업 · 거절 */
    refundAnswer: (jobId: string, kind: 'refund' | 'redo' | 'decline') => Promise<void>;
    /** 가게가 견적 요청에 답함: 보러 갈 날 잡기 · 견적서 보내기 */
    quoteVisit: (quoteId: string) => Promise<void>;
    quoteSend: (quoteId: string) => Promise<void>;
  };
};

const Ctx = createContext<Market | null>(null);

export function MarketProvider(props: { me: string; backend?: MarketBackend; children: ReactNode }) {
  const { me, backend } = props;
  const [data, setData] = useState<MarketData | null>(null);
  const ref = useRef<MarketData | null>(null);
  const [code, setCode] = useState('');
  const [tick, setTick] = useState(0);

  useEffect(() => {
    let alive = true;
    (async () => {
      if (backend) {
        // 실제 서버: 서버 데이터 + 폰에 둔 설정
        const raw = await storage.getItem(PREFS(me));
        const prefs: Prefs = raw ? (JSON.parse(raw) as Prefs) : { region: '전국' };
        try {
          const srv = await backend.load(me);
          if (!alive) return;
          const { inviteCode, ...rest } = srv;
          // 이미 불러왔으면 지금 화면의 설정을, 처음이면 폰에 둔 설정을
          const keep = ref.current ? prefsOf(ref.current) : prefs;
          const d: MarketData = { v: MARKET_VERSION, me, ...keep, region: keep.region || '전국', ...rest };
          ref.current = d;
          setCode(inviteCode);
          setData(d);
        } catch {
          // 잠깐 끊겼으면 조금 뒤 다시
          if (alive) setTimeout(() => alive && setTick((n) => n + 1), 5000);
        }
        return;
      }
      const raw = await storage.getItem(KEY(me));
      let d: MarketData | null = raw ? (JSON.parse(raw) as MarketData) : null;
      if (!d || d.v !== MARKET_VERSION) {
        d = marketSeed(me);
        await storage.setItem(KEY(me), JSON.stringify(d));
      }
      if (!alive) return;
      ref.current = d;
      setData(d);
    })();
    return () => {
      alive = false;
    };
  }, [me, backend, tick]);

  // 실제 서버: 사장님이 보낸 사진·추가 작업·결제 요청이 보이도록 자주 새로 불러온다 (앱이 앞에 있을 때만)
  useEffect(() => {
    if (!backend) return;
    const t = setInterval(() => {
      if (AppState.currentState === 'active') setTick((n) => n + 1);
    }, backend.refreshMs);
    const sub = AppState.addEventListener('change', (st) => {
      if (st === 'active') setTick((n) => n + 1);
    });
    return () => {
      clearInterval(t);
      sub.remove();
    };
  }, [backend]);

  /** 서버에서 바로 다시 불러온다 (내가 무언가를 바꾼 뒤) */
  const refresh = useCallback(async () => {
    if (!backend) return setTick((n) => n + 1);
    if (!ref.current) return;
    const { inviteCode, ...rest } = await backend.load(me);
    const d: MarketData = { ...ref.current, ...rest };
    ref.current = d;
    setCode(inviteCode);
    setData(d);
  }, [backend, me]);

  /** 최신 데이터에 고친 것을 저장. 연달아 불려도 앞의 변경을 덮지 않는다. */
  const change = useCallback(
    async (fn: (d: MarketData) => MarketData) => {
      if (!ref.current) throw new Error('잠깐만요, 아직 불러오는 중이에요.');
      const next = fn(ref.current);
      ref.current = next;
      setData(next);
      if (backend) await storage.setItem(PREFS(me), JSON.stringify(prefsOf(next)));
      else await storage.setItem(KEY(me), JSON.stringify(next));
    },
    [me, backend],
  );

  const value = useMemo<Market>(() => {
    const d = data;
    // 내가 신고한 후기와 차단한 사람의 후기는 나에게 안 보이게 (내 후기는 그대로)
    const seen = (x: MarketData | null) => {
      const rep = new Set(x?.reported ?? []);
      const blk = new Set((x?.blocked ?? []).map((b) => b.id));
      return (ms: MarketShop): MarketShop =>
        !rep.size && !blk.size ? ms : { ...ms, reviews: ms.reviews.filter((r) => r.customerPhone === me || (!rep.has(r.id) && !blk.has(authorOf(r)))) };
    };
    // 시연판: 내 현장 접수가 그 가게 예약 칸을 잡는다 (실제 서버는 market_busy 가 이미 넣어 준다)
    const withHolds = (ms: MarketShop): MarketShop =>
      backend ? ms : { ...ms, bookings: [...ms.bookings, ...jobHolds((ref.current?.jobs ?? d?.jobs ?? []).filter((j) => j.shopId === ms.shop.id), withDefaults(ms.shop.profile).booking.slot, ms.shop.profile?.menu)] };
    const shops = (d?.shops ?? []).map(seen(d)).map(withHolds);
    const rawShopOf = (id: string | undefined) => (id ? ref.current?.shops.find((s) => s.shop.id === id) : undefined);
    const shopOf = (id: string | undefined) => {
      const s = rawShopOf(id);
      return s ? withHolds(seen(ref.current)(s)) : undefined;
    };
    const mustShop = (id: string) => {
      const s = rawShopOf(id);
      if (!s) throw new Error('가게를 찾지 못했어요.');
      return s;
    };
    const jobOf = (id: string) => {
      const j = ref.current?.jobs.find((x) => x.id === id);
      if (!j) throw new Error('맡긴 일을 찾지 못했어요.');
      return j;
    };
    const quoteOf = (id: string) => {
      const q = ref.current?.quotes?.find((x) => x.id === id);
      if (!q) throw new Error('견적을 찾지 못했어요.');
      return q;
    };
    const putQ = (q: Quote) => change((x) => ({ ...x, quotes: (x.quotes ?? []).some((k) => k.id === q.id) ? (x.quotes ?? []).map((k) => (k.id === q.id ? q : k)) : [q, ...(x.quotes ?? [])] }));
    const bookingOf = (id: string) => {
      for (const s of ref.current?.shops ?? []) {
        const b = s.bookings.find((x) => x.id === id);
        if (b) return { s, b };
      }
      throw new Error('예약을 찾지 못했어요.');
    };
    const putB = (b: Booking) =>
      change((x) => ({ ...x, shops: x.shops.map((s) => (s.shop.id === b.shopId ? { ...s, bookings: s.bookings.some((k) => k.id === b.id) ? s.bookings.map((k) => (k.id === b.id ? b : k)) : [b, ...s.bookings] } : s)) }));
    const putJ = (j: Job) => change((x) => ({ ...x, jobs: x.jobs.some((k) => k.id === j.id) ? x.jobs.map((k) => (k.id === j.id ? { ...j, updatedAt: now() } : k)) : [j, ...x.jobs] }));
    const ev = (j: Job, text: string): Job => ({ ...j, events: [...j.events, { at: now(), text }] });
    const ptState = pointState(d?.pointLog ?? []);
    const myPaid = (x: MarketData | null) => (x?.jobs ?? []).some((j) => j.customerPhone === me && j.payment);
    const blockOf = (x: MarketData | null) =>
      x?.invitedBy ? `이미 초대 코드(${x.invitedBy.code})를 넣었어요.` : myPaid(x) ? '초대 코드는 첫 결제 전에만 넣을 수 있어요.' : '';
    const myCode = backend ? code : inviteCodeOf(me);
    /** 실제 서버: 서버에 맡기고 다시 불러온다 */
    const srv = backend;
    const bookingAfter = (id: string) => {
      for (const s of ref.current?.shops ?? []) {
        const b = s.bookings.find((x) => x.id === id);
        if (b) return b;
      }
      throw new Error('예약은 됐는데 목록을 새로 불러오지 못했어요. 예약 탭을 확인해 주세요.');
    };
    const pics = (shopId: string) => demoPhotoSet(industryOf(mustShop(shopId).shop.industry).id);

    return {
      ready: !!d,
      me,
      region: d?.region ?? '전국',
      setRegion: (region) => change((x) => ({ ...x, region })),
      shops,
      shopOf,
      jobs: (d?.jobs ?? []).filter((j) => j.customerPhone === me),
      bookings: shops.flatMap((s) => s.bookings).filter((b) => b.customerPhone === me),
      reviews: shops.flatMap((s) => s.reviews).filter((r) => r.customerPhone === me),
      points: ptState.available,
      pointInfo: ptState,
      pointLog: d?.pointLog ?? [],
      likes: d?.likes ?? [],
      recent: d?.recent ?? [],
      searches: d?.searches ?? [],
      seenAt: d?.seenAt ?? '',
      async toggleLike(id) {
        const on = !(ref.current?.likes ?? []).includes(id);
        await change((x) => ({ ...x, likes: on ? [id, ...(x.likes ?? [])] : (x.likes ?? []).filter((k) => k !== id) }));
        return on;
      },
      async viewShop(id) {
        if ((ref.current?.recent ?? [])[0] === id) return;
        await change((x) => ({ ...x, recent: [id, ...(x.recent ?? []).filter((k) => k !== id)].slice(0, 12) }));
      },
      async addSearch(q) {
        const v = q.trim();
        if (!v || (ref.current?.searches ?? [])[0] === v) return;
        await change((x) => ({ ...x, searches: [v, ...(x.searches ?? []).filter((k) => k !== v)].slice(0, 8) }));
      },
      clearSearches: () => change((x) => ({ ...x, searches: [] })),
      markSeen: () => change((x) => ({ ...x, seenAt: now() })),

      async book(x) {
        const s = mustShop(x.shopId);
        const profile = withDefaults(s.shop.profile);
        const m = profile.menu.find((k) => k.id === x.menuId);
        if (!m) throw new Error('가격표에서 작업을 골라 주세요.');
        if (!x.item.trim()) throw new Error(`${josa(industryOf(s.shop.industry).itemLabel, '을', '를')} 적어 주세요.`);
        const ok = slotsFor(profile, x.date, withHolds(s).bookings, { minutes: m.minutes, seat: m.seat, drop: m.drop }).some((k) => k.time === x.time && k.left > 0);
        if (!ok) throw new Error('방금 그 시간이 마감됐어요. 다른 시간을 골라 주세요.');
        if (s.bookings.some((b) => b.customerPhone === me && isActive(b) && b.date === x.date)) throw new Error('이 가게에 같은 날 예약이 이미 있어요. 예약 탭에서 확인해 주세요.');
        const noshows = s.bookings.filter((b) => b.customerPhone === me && b.status === 'noshow').length;
        if (profile.booking.noshowGuard && noshows >= NOSHOW_LIMIT) throw new Error('예약하고 오지 않은 적이 많아 이 가게는 앱 예약이 어려워요. 가게에 전화로 문의해 주세요.');
        if (srv) {
          const id = await srv.book(x);
          await refresh();
          return bookingAfter(id);
        }
        const t = now();
        const b: Booking = {
          id: uid(), shopId: s.shop.id, customerPhone: me, menuId: m.id, service: m.name, price: m.price, from: m.from, minutes: m.minutes, ...seatFields(m),
          item: x.item.trim(), request: x.request.trim(), date: x.date, time: x.time, status: 'confirmed', createdAt: t, updatedAt: t,
        };
        await putB(b);
        return b;
      },
      async reschedule(id, date, time) {
        const { s, b } = bookingOf(id);
        if (!isActive(b)) throw new Error('이미 끝난 예약이에요.');
        if (b.date === date && b.time === time) throw new Error('지금 예약과 같은 시간이에요.');
        const profile = withDefaults(s.shop.profile);
        const ok = slotsFor(profile, date, withHolds(s).bookings, { minutes: b.minutes, exceptId: b.id, seat: b.seat, drop: b.drop }).some((k) => k.time === time && k.left > 0);
        if (!ok) throw new Error('방금 그 시간이 마감됐어요. 다른 시간을 골라 주세요.');
        if (s.bookings.some((k) => k.id !== b.id && k.customerPhone === me && isActive(k) && k.date === date)) throw new Error('이 가게에 그날 예약이 이미 있어요.');
        if (srv) {
          await srv.reschedule(id, date, time);
          await refresh();
          return bookingAfter(id);
        }
        const nb: Booking = { ...b, date, time, status: 'confirmed', proposed: undefined, fromConfirmed: undefined, reason: undefined, updatedAt: now() };
        await putB(nb);
        return nb;
      },
      async cancelBooking(id, reason) {
        const { b } = bookingOf(id);
        if (!isActive(b)) throw new Error('이미 끝난 예약이에요.');
        if (srv) {
          await srv.cancelBooking(id, reason);
          return refresh();
        }
        await putB({ ...b, status: 'cancelled', cancelledBy: 'customer', reason, proposed: undefined, updatedAt: now() });
      },
      async walkIn(x) {
        const s = mustShop(x.shopId);
        const m = withDefaults(s.shop.profile).menu.find((k) => k.id === x.menuId);
        if (!m) throw new Error('가격표에서 작업을 골라 주세요.');
        const item = x.item.trim();
        const request = x.request.trim();
        if (!item) throw new Error(`${josa(industryOf(s.shop.industry).itemLabel, '을', '를')} 적어 주세요.`);
        if (item.length > 60) throw new Error('맡기는 것은 60자까지 적을 수 있어요.');
        if (request.length > 200) throw new Error('요청은 200자까지 적을 수 있어요.');
        if (srv) {
          const id = await srv.walkIn({ ...x, item, request });
          await refresh();
          const j = ref.current?.jobs.find((k) => k.id === id);
          if (!j) throw new Error('접수는 됐는데 목록을 새로 불러오지 못했어요. 맡긴 일 탭을 확인해 주세요.');
          return j;
        }
        const open = (ref.current?.jobs ?? []).find((k) => k.shopId === s.shop.id && k.customerPhone === me && k.walkIn && k.stage === 0);
        if (open) return open;
        const t = now();
        const j: Job = {
          id: uid(), shopId: s.shop.id, customerPhone: me, item, service: m.name, basePrice: m.price, note: request, stage: 0,
          photos: [], extras: [], events: [{ at: t, text: '손님이 가게 QR로 접수' }], walkIn: true, minutes: m.minutes, createdAt: t, updatedAt: t,
        };
        await putJ(j);
        return j;
      },
      async dropWalkIn(jobId) {
        const j = jobOf(jobId);
        if (!canDropWalkIn(j)) throw new Error('사장님이 이미 맡아서 취소할 수 없어요. 가게에 말씀해 주세요.');
        if (srv) {
          await srv.dropWalkIn(jobId);
          return refresh();
        }
        await change((x) => ({ ...x, jobs: x.jobs.filter((k) => k.id !== jobId) }));
      },
      async answerProposal(id, ok) {
        const { b } = bookingOf(id);
        if (b.status !== 'proposed' || !b.proposed) throw new Error('답할 제안이 없어요.');
        const base = { proposed: undefined, fromConfirmed: undefined, updatedAt: now() };
        if (ok && isPast(b.proposed.date, b.proposed.time)) throw new Error('사장님이 제안한 시간이 이미 지났어요. 가게에 전화하거나 다시 예약해 주세요.');
        if (srv) {
          await srv.answerProposal(b, ok);
          return refresh();
        }
        if (ok) return putB({ ...b, ...base, status: 'confirmed', date: b.proposed.date, time: b.proposed.time, reason: undefined });
        if (b.fromConfirmed) return putB({ ...b, ...base, status: 'confirmed', reason: '손님이 원래 시간을 원해요' });
        return putB({ ...b, ...base, status: 'cancelled', cancelledBy: 'customer', reason: '바뀐 시간이 안 맞아요' });
      },
      async answerExtra(jobId, extraId, ok) {
        const j = jobOf(jobId);
        const e = j.extras.find((x) => x.id === extraId);
        if (!e || e.status !== 'pending') throw new Error('이미 답한 추가 작업이에요.');
        if (srv) {
          await srv.answerExtra(extraId, ok);
          return refresh();
        }
        const extras = j.extras.map((x) => (x.id === extraId ? { ...x, status: ok ? ('approved' as const) : ('declined' as const), decidedAt: now() } : x));
        await putJ(ev({ ...j, extras }, ok ? `손님이 동의했어요 (문자 인증) · ${e.title} ${won(e.amount)}` : `손님이 거절했어요 · ${e.title} → ${e.alt || '하지 않음'}`));
      },
      async pay(jobId, opt) {
        const j = jobOf(jobId);
        if (j.stage !== 3) throw new Error('지금은 결제할 수 없어요.');
        if (pendingExtra(j)) throw new Error('추가 작업에 먼저 답해 주세요.');
        if (srv) {
          // 결제창(나이스페이먼츠) → 서버가 승인·기록. 금액·포인트 한도는 서버가 다시 정한다.
          const r = await srv.pay(j.id, Math.max(0, Math.floor(opt.points)), METHOD_ID[opt.method] ?? 'card');
          if (r.redirected) return new Promise<void>(() => undefined);
          if (!r.ok) throw new Error(r.message ?? '결제하지 못했어요.');
          return refresh();
        }
        const total = totalOf(j);
        // 한 번에 결제 금액의 절반·5,000P까지, 지금 쓸 수 있는 포인트 안에서
        const have = pointState(ref.current?.pointLog ?? []).available;
        const used = Math.max(0, Math.min(Math.floor(opt.points), maxPointsFor(total, have)));
        // 수수료는 그 가게 등급으로 (사장님 앱 정산과 같은 값)
        const ms = mustShop(j.shopId);
        const tier = tierOf(ms.stats ?? statsOf([], ms.reviews));
        const paidAt = new Date();
        const fee = Math.round(total * tier.rate);
        const st = industryOf(mustShop(j.shopId).shop.industry).stages;
        // 초대받아 가입했고 이게 첫 결제(1만 원 이상)면 나도 1,000P (7일 뒤). 초대한 친구 몫은 서버가 준다.
        const first = !myPaid(ref.current) && !!ref.current?.invitedBy && total >= INVITE_RULES.minPay;
        const paid = ev(
          { ...j, stage: 4, payment: { total, rate: tier.rate, fee, payout: total - fee, paidAt: paidAt.toISOString(), payoutOn: payoutDate(paidAt).toISOString(), usedPoints: used || undefined, method: opt.method } },
          `결제 완료 ${won(total)} · ${st[4]}`,
        );
        await change((x) => ({
          ...x,
          jobs: x.jobs.map((k) => (k.id === j.id ? { ...paid, updatedAt: now() } : k)),
          pointLog: [
            ...(first ? [earnLine(`친구 초대 · 첫 결제 축하 (${x.invitedBy?.code})`, INVITE_RULES.friendReward, paidAt.toISOString(), vestAt(paidAt.toISOString(), paidAt.toISOString()))] : []),
            ...(used ? [{ at: now(), text: `결제에 사용 · ${mustShop(j.shopId).shop.name}`, amount: -used }] : []),
            ...x.pointLog,
          ],
        }));
      },
      inviteCode: myCode,
      invitedBy: d?.invitedBy,
      invites: d?.invites ?? [],
      inviteBlock: blockOf(d),
      async enterInvite(raw) {
        const code = cleanCode(raw);
        const block = blockOf(ref.current);
        if (block) throw new Error(block);
        if (!isCodeShape(code)) throw new Error('초대 코드는 영문·숫자 6자리예요.');
        if (code === myCode) throw new Error('내 초대 코드는 넣을 수 없어요.');
        if (srv) {
          await srv.enterInvite(code);
          return refresh();
        }
        // 실제로는 서버가 코드 주인을 찾고, 가입 30일 안인지 확인한다 (use_invite_code)
        await change((x) => ({ ...x, invitedBy: { code, at: now() } }));
      },
      async writeReview(jobId, x) {
        const j = jobOf(jobId);
        if (j.stage !== 4) throw new Error('결제가 끝난 일에만 후기를 쓸 수 있어요.');
        const s = mustShop(j.shopId);
        if (s.reviews.some((r) => r.jobId === j.id)) throw new Error('이 일에는 이미 후기를 썼어요.');
        if (x.text.trim().length < 10) throw new Error('후기를 10자 이상 써 주세요.');
        if (hasBannedWords(x.text)) throw new Error(BANNED_MESSAGE);
        if (srv) {
          await srv.writeReview({ shopId: s.shop.id, jobId: j.id, service: j.service, rating: x.rating, text: x.text, photos: x.photos });
          await refresh();
          const mine = ref.current?.shops.find((k) => k.shop.id === s.shop.id)?.reviews.find((r) => r.jobId === j.id);
          if (!mine) throw new Error('후기는 올렸는데 목록을 새로 불러오지 못했어요.');
          return mine;
        }
        const pts = reviewPointsFor(j.payment?.total ?? 0, { shopId: s.shop.id, mine: (ref.current?.shops ?? []).flatMap((k) => k.reviews.filter((r) => r.customerPhone === me)) });
        const at = now();
        const r: Review = { id: uid(), shopId: s.shop.id, jobId: j.id, customerPhone: me, rating: x.rating, text: x.text.trim(), photos: x.photos, service: j.service, createdAt: now(), points: pts || undefined };
        await change((d2) => ({
          ...d2,
          shops: d2.shops.map((k) => (k.shop.id === s.shop.id ? { ...k, reviews: [r, ...k.reviews] } : k)),
          // 후기 포인트는 결제 7일 뒤에 들어온다
          pointLog: pts ? [earnLine(`후기 포인트 · ${s.shop.name}`, pts, at, vestAt(j.payment?.paidAt ?? at, at)), ...d2.pointLog] : d2.pointLog,
        }));
        return r;
      },
      reported: d?.reported ?? [],
      blocked: d?.blocked ?? [],
      async reportReview(r, reason) {
        if (r.customerPhone === me) throw new Error('내가 쓴 후기는 신고할 수 없어요.');
        if (!reason) throw new Error('신고 이유를 골라 주세요.');
        if (srv) await srv.reportReview(r.id, reason);
        await change((x) => ({ ...x, reported: [...new Set([r.id, ...(x.reported ?? [])])] }));
        if (srv) await refresh();
      },
      async blockAuthor(r) {
        if (r.customerPhone === me) throw new Error('나를 차단할 수는 없어요.');
        const id = authorOf(r);
        if (!id) throw new Error('이 후기는 차단할 수 없어요.');
        const label = authorLabel(r);
        if (srv) await srv.block(id, label);
        await change((x) => ({ ...x, blocked: [{ id, label, at: now() }, ...(x.blocked ?? []).filter((b) => b.id !== id)] }));
        if (srv) await refresh();
      },
      async unblock(id) {
        if (srv) await srv.unblock(id);
        await change((x) => ({ ...x, blocked: (x.blocked ?? []).filter((b) => b.id !== id) }));
        if (srv) await refresh();
      },
      async requestRefund(jobId, x) {
        const j = jobOf(jobId);
        const block = refundBlock(j);
        if (block) throw new Error(block);
        const left = refundLeft(j.payment!);
        if (!x.reason) throw new Error('환불 이유를 골라 주세요.');
        if (x.reason === '기타' && x.detail.trim().length < 2) throw new Error('어떤 문제인지 짧게 적어 주세요.');
        if (!Number.isInteger(x.amount) || x.amount <= 0 || x.amount > left) throw new Error(`환불받을 금액은 1원부터 ${won(left)}까지예요.`);
        if (srv) {
          await srv.requestRefund(jobId, x);
          return refresh();
        }
        const r: Refund = { id: uid(), openedBy: 'customer', reason: x.reason, detail: x.detail.trim(), photoUri: x.photoUri, asked: x.amount, status: 'requested', requestedAt: now() };
        await putJ(ev({ ...j, refunds: [...(j.refunds ?? []), r] }, `손님 환불 요청 ${won(x.amount)} · ${x.reason}`));
      },
      async replyRefund(jobId, action) {
        const j = jobOf(jobId);
        const r = openRefund(j);
        if (!r) throw new Error('진행 중인 환불 요청이 없어요.');
        if (action === 'withdraw' && r.status !== 'requested') throw new Error('가게가 이미 답했어요.');
        if (action !== 'withdraw' && r.status !== 'redo' && r.status !== 'declined') throw new Error('지금은 답할 수 없어요.');
        if (srv) {
          await srv.replyRefund(r.id, action);
          return refresh();
        }
        const status: Refund['status'] = action === 'escalate' ? 'review' : 'closed';
        const text = action === 'withdraw' ? '손님이 환불 요청을 거뒀어요' : action === 'escalate' ? '손님이 맡김 조정을 요청했어요' : r.status === 'redo' ? '손님이 다시 작업을 받아들였어요' : '손님이 가게 답을 받아들였어요';
        await putJ(ev({ ...j, refunds: (j.refunds ?? []).map((x) => (x.id === r.id ? { ...x, status, ...(action === 'withdraw' ? { answer: '손님이 요청을 거뒀어요', answeredAt: now() } : {}) } : x)) }, text));
      },
      live: !!srv,
      refresh,
      quotes: (d?.quotes ?? []).filter((q) => q.customerPhone === me),
      async requestQuote(shopId, x) {
        const s = mustShop(shopId);
        if (!quoteOn(s.shop)) throw new Error('이 가게는 앱으로 견적을 받지 않아요. 가게에 전화해 주세요.');
        const why = checkRequest(x);
        if (why) throw new Error(why);
        const mine = (ref.current?.quotes ?? []).filter((q) => q.customerPhone === me);
        if (mine.some((q) => q.shopId === shopId && quoteOpen(q))) throw new Error('이 가게에 답을 기다리는 견적 요청이 이미 있어요.');
        if (mine.filter((q) => Date.now() - new Date(q.createdAt).getTime() < 86400000).length >= QUOTE_RULES.perDay) throw new Error('견적 요청은 하루에 10번까지 보낼 수 있어요.');
        if (srv) {
          const id = await srv.requestQuote(shopId, x);
          await refresh();
          const q = ref.current?.quotes?.find((k) => k.id === id);
          if (!q) throw new Error('요청은 보냈는데 목록을 새로 불러오지 못했어요. 예약 탭을 확인해 주세요.');
          return q;
        }
        const t = now();
        const q: Quote = {
          id: uid(), shopId, customerPhone: me, title: x.title.trim(), area: x.area.trim(), detail: x.detail.trim(), wantDate: x.wantDate,
          photos: x.photos.slice(0, QUOTE_RULES.photos), status: 'requested', items: [], createdAt: t, updatedAt: t,
        };
        await putQ(q);
        return q;
      },
      async acceptQuote(id) {
        const q = quoteOf(id);
        const v = quoteView(q);
        if (v === 'expired') throw new Error('견적 유효기간이 지났어요. 가게에 다시 요청해 주세요.');
        if (v !== 'quoted') throw new Error('수락할 수 있는 견적이 아니에요.');
        if (srv) {
          const jobId = await srv.acceptQuote(id);
          await refresh();
          const j = ref.current?.jobs.find((k) => k.id === jobId);
          if (!j) throw new Error('수락했는데 목록을 새로 불러오지 못했어요. 맡긴 일 탭을 확인해 주세요.');
          return j;
        }
        const t = now();
        const j: Job = {
          id: uid(), shopId: q.shopId, customerPhone: me, item: q.area || q.title, service: q.title, basePrice: q.total ?? 0, note: '', stage: 0,
          photos: [], extras: [], events: [{ at: t, text: acceptEvent(q) }], quoteId: q.id, createdAt: t, updatedAt: t,
        };
        await putJ(j);
        await putQ({ ...q, status: 'accepted', jobId: j.id, updatedAt: t });
        return j;
      },
      async cancelQuote(id, reason) {
        const q = quoteOf(id);
        if (!quoteOpen(q)) throw new Error('이미 끝난 견적이에요.');
        if (reason.trim().length > QUOTE_RULES.reason) throw new Error(`까닭은 ${QUOTE_RULES.reason}자까지 적을 수 있어요.`);
        if (srv) {
          await srv.closeQuote(id, reason);
          return refresh();
        }
        await putQ({ ...q, status: 'cancelled', closedBy: 'customer', reason: reason.trim() || undefined, updatedAt: now() });
      },
      demo: {
        async quoteVisit(id) {
          const q = quoteOf(id);
          if (q.status !== 'requested') throw new Error('새 요청에서만 해 볼 수 있어요.');
          await putQ({ ...q, status: 'visit', visit: { date: addDaysYmd(ymd(new Date()), 2), time: '10:00', note: '도착 10분 전에 전화드릴게요' }, updatedAt: now() });
        },
        async quoteSend(id) {
          const q = quoteOf(id);
          if (q.status !== 'requested' && q.status !== 'visit') throw new Error('견적을 기다리는 요청에서만 해 볼 수 있어요.');
          const { lines, days } = demoQuoteLines(industryOf(mustShop(q.shopId).shop.industry).id);
          await putQ(applyDraft(q, { items: lines, startDate: addDaysYmd(ymd(new Date()), 10), days, validDays: 7, note: '자재 값이 바뀌면 시작 전에 먼저 말씀드려요.' }, now()));
        },
        async accept(id) {
          const { b } = bookingOf(id);
          if (b.status !== 'requested') throw new Error('사장님 답을 기다리는 예약이 아니에요.');
          await putB({ ...b, status: 'confirmed', updatedAt: now() });
        },
        async arrive(id) {
          const { b } = bookingOf(id);
          if (b.status !== 'confirmed') throw new Error('확정된 예약만 접수할 수 있어요.');
          const t = now();
          const j: Job = {
            id: uid(), shopId: b.shopId, customerPhone: me, item: b.item, service: b.service, basePrice: b.price, note: b.request, stage: 0,
            photos: [], extras: [], events: [{ at: t, text: `예약 손님 도착 · ${b.time} 예약` }], bookingId: b.id, createdAt: t, updatedAt: t,
          };
          await putJ(j);
          await putB({ ...b, status: 'done', jobId: j.id, updatedAt: now() });
          return j;
        },
        async advance(jobId) {
          const j = jobOf(jobId);
          const st = industryOf(mustShop(j.shopId).shop.industry).stages;
          if (j.stage >= 3) throw new Error(j.stage === 3 ? '손님이 결제하면 끝나요.' : '이미 끝난 일이에요.');
          if (pendingExtra(j)) throw new Error('추가 작업에 먼저 답해 주세요.');
          const P = pics(j.shopId);
          const next = (j.stage + 1) as Stage;
          let k: Job = { ...j, stage: next };
          if (next === 1) {
            k.photos = [...k.photos, { id: uid(), uri: P?.front ?? '', kind: 'before' as const, at: now() }].filter((p) => p.uri);
            k = ev(k, `${st[1]} 기록을 손님에게 보냈어요 (사진 ${k.photos.filter((p) => p.kind === 'before').length}장)`);
          } else if (next === 2) k = ev(k, `${st[2]} · 시작 알림을 보냈어요`);
          else {
            k.photos = [...k.photos, { id: uid(), uri: P?.after ?? '', kind: 'after' as const, at: now() }].filter((p) => p.uri);
            k = ev(k, `${st[3]} · 완료 알림과 결제 요청 ${won(totalOf(k))}을 보냈어요`);
          }
          await putJ(k);
        },
        async askExtra(jobId) {
          const j = jobOf(jobId);
          if (j.stage < 1 || j.stage > 2) throw new Error('작업 중일 때만 추가 작업을 물어봐요.');
          if (pendingExtra(j)) throw new Error('이미 답을 기다리는 추가 작업이 있어요.');
          const kit = DEMO_KITS[industryOf(mustShop(j.shopId).shop.industry).id];
          const [title, amount, reason, alt] = kit.extras.find((x) => !j.extras.some((e) => e.title === x[0])) ?? kit.extras[0];
          const e: Extra = { id: uid(), title, amount, reason, alt, status: 'pending', requestedAt: now(), photoUri: j.photos.find((p) => p.kind === 'before')?.uri };
          await putJ(ev({ ...j, stage: 2, extras: [...j.extras, e] }, `추가 작업 동의 요청 · ${title} ${won(amount)}`));
        },
        async friendJoins() {
          const n = String(1000 + Math.floor(Math.random() * 9000));
          await change((x) => ({ ...x, invites: [{ phone: `010-****-${n}`, joinedAt: now() }, ...(x.invites ?? [])] }));
        },
        async friendPays() {
          const list = ref.current?.invites ?? [];
          const f = list.find((k) => !k.paidAt);
          if (!f) throw new Error('첫 결제를 기다리는 친구가 없어요. 먼저 친구가 가입하게 해 보세요.');
          const at = now();
          const capped = rewardedThisMonth(list) >= INVITE_RULES.monthlyMax;
          await change((x) => ({
            ...x,
            invites: (x.invites ?? []).map((k) => (k === f || (k.phone === f.phone && k.joinedAt === f.joinedAt) ? { ...k, paidAt: at, capped: capped || undefined } : k)),
            pointLog: capped ? x.pointLog : [earnLine(`친구 초대 · ${f.phone} 첫 결제`, INVITE_RULES.reward, at, vestAt(at, at)), ...x.pointLog],
          }));
        },
        async refundAnswer(jobId, kind) {
          const j = jobOf(jobId);
          const r = openRefund(j);
          if (!j.payment || !r || (r.status !== 'requested' && r.status !== 'review')) throw new Error('가게 답을 기다리는 환불 요청이 없어요.');
          const t = now();
          if (kind !== 'refund') {
            const answer = kind === 'redo' ? '내일 다시 무료로 작업해 드릴게요. 편한 시간에 맡겨 주세요.' : '맡길 때 사진과 비교해 보니 작업은 안내대로 됐어요.';
            await putJ(ev({ ...j, refunds: (j.refunds ?? []).map((x) => (x.id === r.id ? { ...x, status: kind === 'redo' ? ('redo' as const) : ('declined' as const), answer, answeredAt: t } : x)) }, kind === 'redo' ? '가게가 다시 작업을 제안했어요' : '가게가 환불을 거절했어요'));
            return;
          }
          const ok = settleRefund(j, { ...r, amount: r.asked, answeredAt: t }, t, payoutDate);
          const shopName = mustShop(j.shopId).shop.name;
          // 다 환불되면 그 일의 후기 포인트를 거둔다 (아직 안 들어왔으면 앞으로 들어올 포인트에서 빠진다)
          const review = mustShop(j.shopId).reviews.find((x) => x.jobId === j.id && x.customerPhone === me);
          const takeBack = refundLeft(ok.payment) === 0 && review?.points ? review.points : 0;
          await change((x) => ({
            ...x,
            jobs: x.jobs.map((k) => (k.id === j.id ? { ...ev(ev({ ...k, payment: ok.payment, refunds: (k.refunds ?? []).map((y) => (y.id === r.id ? ok.refund : y)) }, `가게가 환불하기로 했어요 · ${won(r.asked)}`), `환불 완료 ${won(r.asked)}`), updatedAt: now() } : k)),
            pointLog: [
              ...(takeBack ? [{ at: t, text: `환불로 후기 포인트 회수 · ${shopName}`, amount: -takeBack }] : []),
              ...(ok.refund.points ? [earnLine(`환불로 돌려받음 · ${shopName}`, ok.refund.points, t)] : []),
              ...x.pointLog,
            ],
          }));
        },
        async reset() {
          const d2 = marketSeed(me);
          ref.current = d2;
          setData(d2);
          await storage.setItem(KEY(me), JSON.stringify(d2));
        },
      },
    };
  }, [data, me, change, backend, code, refresh]);

  return <Ctx.Provider value={value}>{props.children}</Ctx.Provider>;
}

export function useMarket(): Market {
  const c = useContext(Ctx);
  if (!c) throw new Error('useMarket은 MarketProvider 안에서 써야 해요.');
  return c;
}
