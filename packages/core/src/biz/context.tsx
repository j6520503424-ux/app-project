import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { AppState } from 'react-native';

import { newId } from '../id';
import { maskKrPhone } from '../phone';
import { industryOf, type IndustryId } from './industries';
import { DEMO_KITS } from './demo-kits';
import { addDaysYmd, isActive, isPast, NOSHOW_LIMIT, replyLeft, seatFields, slotsFor, jobHolds, ymd, type Block, type Booking } from './booking';
import { withDefaults, type MenuItem, type ShopProfile } from './profile';
import { acceptEvent, applyDraft, checkDraft, QUOTE_RULES, type Quote, type QuoteDraft } from './quote';
import { won } from './money';
import { readyText } from '../market/view';
import { REVIEW_MAX, type Review } from './reviews';
import type { BizStore, Notes } from './store';
import { openRefund, REFUND_REASONS, REFUND_RULES, refundLeft, settleRefund } from './refund';
import { effectiveTier, payoutDate, type Promo, type ShopStats, type Tier } from './tier';
import { canDropWalkIn, PAY_REMIND, pendingExtra, remindBlock, totalOf, type AddressHit, type Extra, type Job, type JobInput, type PhotoKind, type Refund, type Shop, type ShopInput, type Stage } from './types';
import { BANNED_MESSAGE, hasBannedWords } from './words';

const uid = newId;
const now = () => new Date().toISOString();

type Biz = {
  ready: boolean;
  shop: Shop | null;
  jobs: Job[];
  stats: ShopStats;
  /** 지금 쓰는 등급·요율 (사전 신청 혜택이 살아 있으면 그 요율, promo 에 기간) */
  tier: Tier & { promo?: Promo };
  saveShop: (input: ShopInput) => Promise<Shop>;
  /** 주소 검색 (실제 서버만). 없으면 주소를 직접 적는다. */
  searchAddress?: (q: string) => Promise<AddressHit[]>;
  /** 가게 꾸미기. 없던 가게면 빈 프로필이 나온다. */
  profile: ShopProfile;
  saveProfile: (p: Partial<ShopProfile>) => Promise<void>;
  createJob: (input: JobInput) => Promise<Job>;
  addPhotos: (jobId: string, kind: PhotoKind, uris: string[]) => Promise<void>;
  /** 다음 단계로. 1 기록 보내기 · 2 작업 시작 · 3 완료 알림 */
  advance: (jobId: string) => Promise<void>;
  requestExtra: (jobId: string, x: Pick<Extra, 'title' | 'amount' | 'reason' | 'alt' | 'photoUri'>) => Promise<void>;
  /** 손님 쪽 응답. 손님 앱이 붙기 전에는 시연 버튼에서만 부른다. */
  answerExtra: (jobId: string, extraId: string, ok: boolean) => Promise<void>;
  /** 손님 결제 완료. 손님 앱·PG가 붙기 전에는 시연 버튼에서만 부른다. */
  markPaid: (jobId: string) => Promise<void>;

  /**
   * 손님 환불 요청에 답: 환불(금액) · 다시 작업(안내) · 거절(이유).
   * 실제 서버는 결제 취소 뒤 정산에서 빼고, 시연판은 바로 환불된 것으로 보인다.
   */
  answerRefund: (
    jobId: string,
    a: { type: 'refund'; amount: number; note?: string } | { type: 'redo'; note: string } | { type: 'decline'; note: string },
  ) => Promise<void>;
  /** 손님 요청 없이 먼저 환불 (잘못 받은 금액 등) */
  refundJob: (jobId: string, amount: number, reason: string) => Promise<void>;
  /** 시연: 결제 끝난 일에 손님이 환불을 요청한 것처럼 */
  demoRefundRequest: (jobId: string) => Promise<void>;

  bookings: Booking[];
  /** 예약 + 현장 접수가 잡은 자리 (빈 시간 계산·시간표용). 현장 접수 것은 id가 WALKIN_HOLD로 시작 */
  busy: Booking[];
  /**
   * 사장님 답: 수락 · 거절(이유) · 다른 시간 제안(요청이든 확정이든) · 제안 거두기(확정 예약만)
   * · 취소(이유) · 노쇼
   */
  decideBooking: (
    id: string,
    a:
      | { type: 'accept' }
      | { type: 'decline'; reason: string }
      | { type: 'propose'; date: string; time: string; reason?: string }
      | { type: 'withdraw' }
      | { type: 'cancel'; reason: string }
      | { type: 'noshow' },
  ) => Promise<void>;
  /** 시간 막기 · 풀기 */
  addBlock: (b: Omit<Block, 'id'>) => Promise<void>;
  removeBlock: (id: string) => Promise<void>;
  /** 손님 메모 (번호 → 메모, 사장님만 봄) */
  notes: Notes;
  saveNote: (phone: string, memo: string) => Promise<void>;
  /** 가게 QR로 잘못 들어온 접수를 맡기 전에 지운다 */
  dropWalkIn: (jobId: string) => Promise<void>;
  /** 완료 알림 뒤 결제하지 않은 손님에게 결제 요청을 다시 보낸다 (6시간에 한 번, 3번까지) */
  remindPay: (jobId: string) => Promise<void>;
  /** 손님이 맡김 밖에서 냈을 때 닫는다. 수수료·단골·후기·포인트에 들어가지 않는다. */
  closeOffline: (jobId: string) => Promise<void>;
  /** 새로 불러오기 (당겨서 새로고침) */
  refresh: () => Promise<void>;
  /** 손님에게 알려 줄 완료 예정 시각 (null이면 지움). 완료 알림 전까지만. */
  setReady: (jobId: string, iso: string | null) => Promise<void>;
  /** 손님이 답하기 전에 추가 작업 요청을 거둔다 */
  withdrawExtra: (jobId: string, extraId: string) => Promise<void>;
  /** 예약 손님이 왔을 때. 맡은 일을 만들고 그 id를 돌려준다. */
  checkIn: (bookingId: string) => Promise<Job>;
  /** 손님 후기. 사장님은 답글(달기·고치기·지우기)과 신고만 한다. */
  reviews: Review[];
  replyReview: (id: string, text: string) => Promise<void>;
  reportReview: (id: string, reason: string) => Promise<void>;
  /** 시연: 결제 끝난 일에 손님이 후기를 남긴 것처럼 */
  demoReview: () => Promise<Review>;
  /** 시연: 손님 앱에서 새 예약이 들어온 것처럼 */
  demoBooking: () => Promise<Booking>;
  /** 시연: 손님이 바뀐 시간에 답함 */
  demoAnswerProposal: (bookingId: string, ok: boolean) => Promise<void>;
  /** 시연: 예약 없이 온 손님이 가게 QR로 접수함 */
  demoWalkIn: () => Promise<Job>;
  /** 손님 견적 요청 (최근이 앞) */
  quotes: Quote[];
  /** 보러 갈 날 잡기 (요청·방문 예정일 때) */
  visitQuote: (id: string, v: { date: string; time: string; note: string }) => Promise<void>;
  /** 견적서 보내기 (다시 보내면 앞의 것을 바꾼다) */
  sendQuote: (id: string, d: QuoteDraft) => Promise<void>;
  /** 이번 일은 어렵다고 답하기 */
  declineQuote: (id: string, reason: string) => Promise<void>;
  /** 시연: 손님이 견적 요청을 보냄 · 보낸 견적에 손님이 답함(수락이면 맡은 일이 생긴다) */
  demoQuoteRequest: () => Promise<Quote>;
  demoQuoteAnswer: (id: string, ok: boolean) => Promise<Job | null>;
  /** 시연판에서 다른 업종의 시연 가게로 바꿀 수 있으면 함수, 아니면 없음 */
  demoSwitch?: (industry: IndustryId) => Promise<void>;
};

const Ctx = createContext<Biz | null>(null);

export function BizProvider(props: { ownerId: string; store: BizStore; children: ReactNode }) {
  const { ownerId, store } = props;
  const [ready, setReady] = useState(false);
  const [shop, setShop] = useState<Shop | null>(null);
  const [jobs, setJobs] = useState<Job[]>([]);
  const [stats, setStats] = useState<ShopStats>({ regulars: 0, reviews: 0 });
  // 연달아 고칠 때(사진 추가 → 바로 보내기) 옛 목록을 덮어쓰지 않도록 최신 목록을 따로 들고 있는다.
  const latest = useRef<Job[]>([]);
  const [bookings, setBookings] = useState<Booking[]>([]);
  const latestB = useRef<Booking[]>([]);
  const shopRef = useRef<Shop | null>(null);
  shopRef.current = shop;
  const [notes, setNotes] = useState<Notes>({});
  const [reviews, setReviews] = useState<Review[]>([]);
  const latestR = useRef<Review[]>([]);
  const [quotes, setQuotes] = useState<Quote[]>([]);
  const latestQ = useRef<Quote[]>([]);
  const [reload, setReload] = useState(0);

  useEffect(() => {
    let alive = true;
    (async () => {
      const s = await store.getShop(ownerId);
      const [j, st, b, n, r, q] = s
        ? await Promise.all([store.listJobs(s.id), store.stats(s.id), store.listBookings(s.id), store.getNotes(s.id), store.listReviews(s.id), store.listQuotes(s.id)])
        : [[], { regulars: 0, reviews: 0 }, [], {}, [], []];
      if (!alive) return;
      latestQ.current = q;
      setQuotes(q);
      latestR.current = r;
      setReviews(r);
      setNotes(n);
      latestB.current = b;
      setBookings(b);
      setShop(s);
      latest.current = j;
      setJobs(j);
      setStats(st);
      setReady(true);
    })();
    return () => {
      alive = false;
    };
  }, [ownerId, store, reload]);

  const tier = effectiveTier(stats);

  const put = useCallback(
    async (job: Job) => {
      await store.saveJob(job);
      const all = latest.current;
      latest.current = all.some((x) => x.id === job.id) ? all.map((x) => (x.id === job.id ? job : x)) : [job, ...all];
      setJobs(latest.current);
      setStats(await store.stats(job.shopId));
    },
    [store],
  );

  const edit = useCallback(
    async (jobId: string, fn: (j: Job) => Job) => {
      const j = latest.current.find((x) => x.id === jobId);
      if (!j) throw new Error('맡은 일을 찾지 못했어요.');
      await put({ ...fn(j), updatedAt: now() });
    },
    [put],
  );

  const putB = useCallback(
    async (b: Booking) => {
      await store.saveBooking(b);
      const all = latestB.current;
      latestB.current = all.some((x) => x.id === b.id) ? all.map((x) => (x.id === b.id ? b : x)) : [b, ...all];
      setBookings(latestB.current);
    },
    [store],
  );

  const putR = useCallback(
    async (r: Review) => {
      await store.saveReview(r);
      latestR.current = latestR.current.some((x) => x.id === r.id) ? latestR.current.map((x) => (x.id === r.id ? r : x)) : [r, ...latestR.current];
      setReviews(latestR.current);
      setStats(await store.stats(r.shopId));
    },
    [store],
  );

  const putQ = useCallback(
    async (q: Quote) => {
      await store.saveQuote(q);
      latestQ.current = latestQ.current.some((x) => x.id === q.id) ? latestQ.current.map((x) => (x.id === q.id ? q : x)) : [q, ...latestQ.current];
      setQuotes(latestQ.current);
    },
    [store],
  );

  // 실제 서버: 손님 예약·동의·결제가 들어오면 보이도록 자주 새로 불러온다 (앱이 앞에 있을 때만)
  useEffect(() => {
    const ms = store.refreshMs;
    if (!ms) return;
    const t = setInterval(() => {
      if (AppState.currentState === 'active') setReload((n) => n + 1);
    }, ms);
    const sub = AppState.addEventListener('change', (st) => {
      if (st === 'active') setReload((n) => n + 1);
    });
    return () => {
      clearInterval(t);
      sub.remove();
    };
  }, [store]);

  // 답 기한이 지난 요청은 자동 취소 (서버에서는 expire_booking_requests가 5분마다 한다)
  useEffect(() => {
    if (!shop || store.live) return;
    const rules = withDefaults(shop.profile).booking;
    const tick = () => {
      for (const b of latestB.current) {
        const left = replyLeft(b, rules);
        if (left !== null && left < 0) void putB({ ...b, status: 'cancelled', cancelledBy: 'auto', reason: '사장님이 답 기한 안에 답하지 못했어요', updatedAt: now() });
      }
    };
    tick();
    const t = setInterval(tick, 60000);
    return () => clearInterval(t);
  }, [shop, putB, store]);

  const value = useMemo<Biz>(() => {
    const ev = (j: Job, text: string): Job => ({ ...j, events: [...j.events, { at: now(), text }] });
    const makeJob = async (input: JobInput, first: string, extra: Partial<Job> = {}) => {
      if (!shop) throw new Error('가게 등록이 먼저예요.');
      const t = now();
      const j: Job = { ...input, id: uid(), shopId: shop.id, stage: 0, photos: [], extras: [], events: [{ at: t, text: first }], createdAt: t, updatedAt: t, ...extra };
      await put(j);
      return j;
    };
    const profile = withDefaults(shop?.profile);
    const held = () => [...latestB.current, ...jobHolds(latest.current, profile.booking.slot, profile.menu)];
    const findB = (id: string) => {
      const b = latestB.current.find((x) => x.id === id);
      if (!b) throw new Error('예약을 찾지 못했어요.');
      return b;
    };
    const saveB = (b: Booking, p: Partial<Booking>) => putB({ ...b, ...p, updatedAt: now() });
    const ind = industryOf(shop?.industry);
    const kit = DEMO_KITS[ind.id];
    const demoItems = kit ? kit.items : [ind.itemHint];
    const demoPhone = () => '010' + String(Math.floor(10000000 + Math.random() * 89999999));
    const pick = <T,>(a: T[]) => a[Math.floor(Math.random() * a.length)];
    const this_ = {
      async saveProfile(p: Partial<ShopProfile>) {
        const cur = shopRef.current;
        if (!cur) throw new Error('가게 등록이 먼저예요.');
        const s: Shop = { ...cur, profile: { ...withDefaults(cur.profile), ...p } };
        shopRef.current = s;
        await store.saveShop(s);
        setShop(s);
      },
    };
    const reloadJobs = async () => {
      if (!shop) return;
      const js = await store.listJobs(shop.id);
      latest.current = js;
      setJobs(js);
    };
    const reseed = store.reseed?.bind(store);
    const findQ = (id: string) => {
      const q = latestQ.current.find((x) => x.id === id);
      if (!q) throw new Error('견적 요청을 찾지 못했어요.');
      return q;
    };
    const reloadQuotes = async () => {
      if (!shop) return;
      const qs = await store.listQuotes(shop.id);
      latestQ.current = qs;
      setQuotes(qs);
    };
    return {
      demoSwitch: reseed
        ? async (industry: IndustryId) => {
            await reseed(ownerId, industry);
            setReload((n) => n + 1);
          }
        : undefined,
      ready,
      shop,
      jobs,
      stats,
      tier,
      searchAddress: store.searchAddress?.bind(store),
      async saveShop(input) {
        const s: Shop = shop ? { ...shop, ...input } : { ...input, id: uid(), ownerId, createdAt: now() };
        await store.saveShop(s);
        setShop(s);
        return s;
      },
      profile: withDefaults(shop?.profile),
      saveProfile: this_.saveProfile,
      createJob: (input) => makeJob(input, `접수 · ${maskKrPhone(input.customerPhone)} 손님`),
      addPhotos: (jobId, kind, uris) =>
        edit(jobId, (j) => ({ ...j, photos: [...j.photos, ...uris.map((uri) => ({ id: uid(), uri, kind, at: now() }))] })),
      advance: (jobId) =>
        edit(jobId, (j) => {
          const st = industryOf(shop?.industry).stages;
          if (j.stage >= 3) return j;
          if (j.stage === 0 && !j.photos.some((p) => p.kind === 'before')) throw new Error('맡을 때 사진을 1장 이상 찍어 주세요.');
          if (j.stage === 2 && pendingExtra(j)) throw new Error('손님이 추가 작업에 답하면 완료할 수 있어요.');
          if (j.stage === 2 && !j.photos.some((p) => p.kind === 'after')) throw new Error('완료 사진을 1장 이상 찍어 주세요. 손님이 결제하기 전에 확인해요.');
          const next = (j.stage + 1) as Stage;
          const text =
            next === 1
              ? `${st[1]} 기록을 손님에게 보냈어요 (사진 ${j.photos.filter((p) => p.kind === 'before').length}장)`
              : next === 2
                ? `${st[2]} · 시작 알림을 보냈어요`
                : `${st[3]} · 완료 알림과 결제 요청 ${won(totalOf(j))}을 보냈어요`;
          return ev({ ...j, stage: next }, text);
        }),
      requestExtra: (jobId, x) =>
        edit(jobId, (j) => {
          if (pendingExtra(j)) throw new Error('먼저 보낸 추가 작업 요청에 손님이 답해야 해요.');
          const e: Extra = { ...x, id: uid(), status: 'pending', requestedAt: now() };
          return ev({ ...j, extras: [...j.extras, e] }, `추가 작업 동의 요청 · ${x.title} ${won(x.amount)}`);
        }),
      answerExtra: (jobId, extraId, ok) =>
        edit(jobId, (j) => {
          const e = j.extras.find((x) => x.id === extraId);
          const extras = j.extras.map((x) => (x.id === extraId ? { ...x, status: ok ? ('approved' as const) : ('declined' as const), decidedAt: now() } : x));
          return ev({ ...j, extras }, ok ? `손님이 동의했어요 (문자 인증) · ${e?.title} ${won(e?.amount ?? 0)}` : `손님이 거절했어요 · ${e?.title} → ${e?.alt || '하지 않음'}`);
        }),
      markPaid: (jobId) =>
        edit(jobId, (j) => {
          if (j.stage !== 3) return j;
          const paidAt = new Date();
          const total = totalOf(j);
          const fee = Math.round(total * tier.rate);
          const payment = { total, rate: tier.rate, fee, payout: total - fee, paidAt: paidAt.toISOString(), payoutOn: payoutDate(paidAt).toISOString() };
          return ev({ ...j, stage: 4, payment }, `결제 완료 ${won(total)} · ${industryOf(shop?.industry).stages[4]}`);
        }),
      async answerRefund(jobId, a) {
        const j = latest.current.find((x) => x.id === jobId);
        const r = j && openRefund(j);
        if (!j?.payment || !r || r.status !== 'requested') throw new Error('답할 환불 요청이 없어요.');
        const note = (a.note ?? '').trim();
        if (a.type === 'refund') {
          if (!Number.isInteger(a.amount) || a.amount <= 0 || a.amount > refundLeft(j.payment)) throw new Error(`환불 금액은 1원부터 ${won(refundLeft(j.payment))}까지예요.`);
        } else if (note.length < REFUND_RULES.answerMin) throw new Error(`손님에게 보낼 안내를 ${REFUND_RULES.answerMin}자 이상 적어 주세요.`);
        if (store.answerRefund && shop) {
          await store.answerRefund(r.id, a.type, a.type === 'refund' ? a.amount : 0, note);
          return reloadJobs();
        }
        const t = now();
        if (a.type === 'refund') {
          const ok = settleRefund(j, { ...r, amount: a.amount, answer: note || undefined, answeredAt: t }, t, payoutDate);
          return edit(jobId, (k) =>
            ev(ev({ ...k, payment: ok.payment, refunds: (k.refunds ?? []).map((x) => (x.id === r.id ? ok.refund : x)) }, `가게가 환불하기로 했어요 · ${won(a.amount)}`), `환불 완료 ${won(a.amount)}`),
          );
        }
        const status: Refund['status'] = a.type === 'redo' ? 'redo' : 'declined';
        return edit(jobId, (k) =>
          ev({ ...k, refunds: (k.refunds ?? []).map((x) => (x.id === r.id ? { ...x, status, answer: note, answeredAt: t } : x)) }, a.type === 'redo' ? '가게가 다시 작업을 제안했어요' : '가게가 환불을 거절했어요'),
        );
      },
      async refundJob(jobId, amount, reason) {
        const j = latest.current.find((x) => x.id === jobId);
        if (!j?.payment) throw new Error('결제한 일만 환불할 수 있어요.');
        if (openRefund(j)) throw new Error('진행 중인 환불이 있어요. 그 건부터 처리해 주세요.');
        if (!Number.isInteger(amount) || amount <= 0 || amount > refundLeft(j.payment)) throw new Error(`환불 금액은 1원부터 ${won(refundLeft(j.payment))}까지예요.`);
        if (reason.trim().length < 2) throw new Error('환불 이유를 적어 주세요.');
        if (store.ownerRefund && shop) {
          await store.ownerRefund(jobId, amount, reason);
          return reloadJobs();
        }
        const t = now();
        const r: Refund = { id: uid(), openedBy: 'owner', reason: reason.trim(), detail: '', asked: amount, amount, status: 'approved', requestedAt: t, answeredAt: t };
        const ok = settleRefund(j, r, t, payoutDate);
        await edit(jobId, (k) => ev(ev({ ...k, payment: ok.payment, refunds: [...(k.refunds ?? []), ok.refund] }, `가게가 직접 환불 ${won(amount)} · ${reason.trim()}`), `환불 완료 ${won(amount)}`));
      },
      async demoRefundRequest(jobId) {
        const j = latest.current.find((x) => x.id === jobId);
        if (!j?.payment) throw new Error('결제한 일에서만 해 볼 수 있어요.');
        if (openRefund(j) || refundLeft(j.payment) <= 0) throw new Error('이미 환불 중이거나 모두 환불된 일이에요.');
        const asked = Math.min(refundLeft(j.payment), Math.max(1000, Math.round(j.payment.total * 0.3 / 1000) * 1000));
        const r: Refund = {
          id: uid(), openedBy: 'customer', reason: REFUND_REASONS[0], detail: pick(['맡길 때 말씀드린 부분이 그대로예요. 사진 보시면 보여요.', '끝났다고 해서 찾아왔는데 마무리가 덜 된 것 같아요.']),
          asked, status: 'requested', requestedAt: now(),
        };
        await edit(jobId, (k) => ev({ ...k, refunds: [...(k.refunds ?? []), r] }, `손님 환불 요청 ${won(asked)} · ${r.reason}`));
      },
      bookings,
      busy: [...bookings, ...jobHolds(jobs, profile.booking.slot, profile.menu)],
      async decideBooking(id, a) {
        const b = findB(id);
        const fits = (date: string, time: string) =>
          slotsFor(profile, date, held(), { exceptId: b.id, minutes: b.minutes, seat: b.seat, drop: b.drop }).some((x) => x.time === time && x.left > 0);
        if (a.type === 'accept') {
          if (b.status !== 'requested') throw new Error('이미 답한 예약이에요.');
          if (isPast(b.date, b.time)) throw new Error('예약 시간이 이미 지났어요. 손님과 통화해 다른 시간을 잡아 주세요.');
          return saveB(b, { status: 'confirmed' });
        }
        if (a.type === 'decline') {
          if (b.status !== 'requested') throw new Error('이미 답한 예약이에요.');
          return saveB(b, { status: 'declined', reason: a.reason });
        }
        if (a.type === 'propose') {
          if (b.status !== 'requested' && b.status !== 'confirmed') throw new Error('지금은 시간을 바꿀 수 없는 예약이에요.');
          if (!fits(a.date, a.time)) throw new Error('그 시간으로는 바꿀 수 없어요. 다른 시간을 골라 주세요.');
          return saveB(b, { status: 'proposed', proposed: { date: a.date, time: a.time }, fromConfirmed: b.status === 'confirmed', reason: a.reason || undefined });
        }
        if (a.type === 'withdraw') {
          if (b.status !== 'proposed' || !b.fromConfirmed) throw new Error('거둘 제안이 없어요.');
          return saveB(b, { status: 'confirmed', proposed: undefined, fromConfirmed: undefined, reason: undefined });
        }
        if (a.type === 'cancel') {
          if (!isActive(b)) throw new Error('이미 끝난 예약이에요.');
          return saveB(b, { status: 'cancelled', reason: a.reason, cancelledBy: 'owner', proposed: undefined });
        }
        if (b.status !== 'confirmed') throw new Error('확정된 예약만 노쇼로 바꿀 수 있어요.');
        if (!isPast(b.date, b.time)) throw new Error('예약 시간이 지나야 노쇼로 바꿀 수 있어요.');
        return saveB(b, { status: 'noshow' });
      },
      async addBlock(x) {
        if (x.from && x.from >= x.to) throw new Error('끝나는 시간이 시작보다 늦어야 해요.');
        await this_.saveProfile({ blocks: [...profile.blocks.filter((k) => k.date >= ymd(new Date())), { ...x, id: uid() }].sort((p, q) => (p.date + p.from).localeCompare(q.date + q.from)) });
      },
      async removeBlock(id) {
        await this_.saveProfile({ blocks: profile.blocks.filter((k) => k.id !== id) });
      },
      notes,
      async saveNote(phone, memo) {
        if (!shop) return;
        await store.saveNote(shop.id, phone, memo);
        setNotes(await store.getNotes(shop.id));
      },
      async dropWalkIn(jobId) {
        const j = latest.current.find((x) => x.id === jobId);
        if (!j) throw new Error('맡은 일을 찾지 못했어요.');
        if (!canDropWalkIn(j)) throw new Error('이미 맡은 일이라 지울 수 없어요.');
        await store.dropWalkIn(j);
        await reloadJobs();
      },
      async remindPay(jobId) {
        const j = latest.current.find((x) => x.id === jobId);
        const why = j ? remindBlock(j) : '맡은 일을 찾지 못했어요.';
        if (why) throw new Error(why);
        if (store.remindPay && shop) {
          await store.remindPay(jobId);
          return reloadJobs();
        }
        await edit(jobId, (k) => ev({ ...k, payReminds: (k.payReminds ?? 0) + 1, payRemindedAt: now() }, `결제 요청을 다시 보냈어요 (${(k.payReminds ?? 0) + 1}/${PAY_REMIND.max})`));
      },
      async closeOffline(jobId) {
        const j = latest.current.find((x) => x.id === jobId);
        if (!j || j.stage !== 3 || j.payment || j.offlineAt) throw new Error('완료 알림을 보낸 일만 닫을 수 있어요.');
        if (store.closeOffline && shop) {
          await store.closeOffline(jobId);
          return reloadJobs();
        }
        await edit(jobId, (k) => ev({ ...k, stage: 4, offlineAt: now() }, '가게가 맡김 밖에서 결제받고 닫았어요'));
      },
      async refresh() {
        setReload((n) => n + 1);
      },
      async setReady(jobId, iso) {
        const j = latest.current.find((x) => x.id === jobId);
        if (!j || j.stage >= 3) throw new Error('완료 알림을 보내기 전에만 정할 수 있어요.');
        if (iso) {
          const t = new Date(iso).getTime();
          if (isNaN(t) || t < Date.now() - 3600000 || t > Date.now() + 90 * 86400000) throw new Error('완료 예정 시간은 지금부터 90일 안으로 정해 주세요.');
        }
        if ((j.readyBy ?? null) === iso) return;
        await edit(jobId, (k) => ev({ ...k, readyBy: iso ?? undefined }, iso ? `완료 예정 · ${readyText(iso, null)}` : '완료 예정 시간을 지웠어요'));
      },
      async withdrawExtra(jobId, extraId) {
        const j = latest.current.find((x) => x.id === jobId);
        const e = j?.extras.find((x) => x.id === extraId);
        if (!j || !e) throw new Error('추가 작업 요청을 찾지 못했어요.');
        if (e.status !== 'pending') throw new Error('손님이 이미 답한 요청이에요.');
        if (store.withdrawExtra && shop) {
          await store.withdrawExtra(extraId);
          return reloadJobs();
        }
        await edit(jobId, (k) =>
          ev({ ...k, extras: k.extras.map((x) => (x.id === extraId ? { ...x, status: 'withdrawn' as const, decidedAt: now() } : x)) }, `추가 작업 요청을 거뒀어요 · ${e.title}`),
        );
      },
      async checkIn(bookingId) {
        const b = findB(bookingId);
        if (b.status !== 'confirmed') throw new Error('확정된 예약만 접수할 수 있어요.');
        if (store.checkIn && shop) {
          const id = await store.checkIn(b.id);
          const [js, bs] = await Promise.all([store.listJobs(shop.id), store.listBookings(shop.id)]);
          latest.current = js;
          setJobs(js);
          latestB.current = bs;
          setBookings(bs);
          const j = js.find((x) => x.id === id);
          if (!j) throw new Error('접수는 됐는데 목록을 새로 불러오지 못했어요. 화면을 다시 열어 주세요.');
          return j;
        }
        const j = await makeJob(
          { customerPhone: b.customerPhone, item: b.item, service: b.service, basePrice: b.price, note: b.request },
          `예약 손님 도착 · ${maskKrPhone(b.customerPhone)} · ${b.time} 예약`,
          { bookingId: b.id },
        );
        await saveB(b, { status: 'done', jobId: j.id });
        return j;
      },
      reviews,
      async replyReview(id, text) {
        const r = latestR.current.find((x) => x.id === id);
        if (!r) throw new Error('후기를 찾지 못했어요.');
        const v = text.trim().slice(0, REVIEW_MAX.reply);
        if (hasBannedWords(v)) throw new Error(BANNED_MESSAGE);
        await putR({ ...r, reply: v ? { text: v, at: now() } : undefined });
      },
      async reportReview(id, reason) {
        const r = latestR.current.find((x) => x.id === id);
        if (!r) throw new Error('후기를 찾지 못했어요.');
        if (r.report) throw new Error('이미 신고한 후기예요.');
        await putR({ ...r, report: { reason, at: now(), status: 'pending' } });
      },
      async demoReview() {
        if (!shop) throw new Error('가게 등록이 먼저예요.');
        const done = new Set(latestR.current.map((r) => r.jobId));
        const j = latest.current.find((x) => x.stage === 4 && !done.has(x.id));
        if (!j) throw new Error('후기를 쓸 수 있는 결제 끝난 일이 없어요. 맡은 일을 끝내고 결제까지 해 보세요.');
        const sample = pick([
          { rating: 5 as const, text: '맡길 때 사진을 먼저 보내 주셔서 안심됐어요. 끝나고 완료 사진도 와서 좋았어요.' },
          { rating: 5 as const, text: '말한 시간에 딱 맞춰 끝났어요. 다음에도 맡길게요.' },
          { rating: 4 as const, text: '결과는 만족해요. 다만 주말이라 조금 기다렸어요.' },
          { rating: 3 as const, text: '괜찮았는데 생각보다 오래 걸렸어요.' },
        ]);
        const r: Review = { id: uid(), shopId: shop.id, jobId: j.id, customerPhone: j.customerPhone, service: j.service, photos: [], createdAt: now(), ...sample };
        await putR(r);
        return r;
      },
      async demoBooking() {
        if (!shop) throw new Error('가게 등록이 먼저예요.');
        const m: Omit<MenuItem, 'id' | 'note'> & { id?: string } = profile.menu.length ? pick(profile.menu) : { id: undefined, name: ind.serviceHint, price: ind.priceHint, from: false, minutes: 60 };
        let date = '';
        let time = '';
        for (let d = 1; d <= 7 && !time; d++) {
          const day = addDaysYmd(ymd(new Date()), d);
          const free = slotsFor(profile, day, held(), { minutes: m.minutes, seat: m.seat, drop: m.drop }).filter((x) => x.left > 0);
          if (free.length) {
            date = day;
            time = pick(free).time;
          }
        }
        if (!time) throw new Error('예약 받을 빈 시간이 없어요. 영업시간이나 예약 설정을 확인해 주세요.');
        // 가끔은 전에 왔던 손님이 다시 예약한다
        const known = [...new Set(latest.current.map((j) => j.customerPhone))];
        const again = known.length && Math.random() < 0.4 ? pick(known) : '';
        const noshows = latestB.current.filter((x) => x.customerPhone === again && x.status === 'noshow').length;
        // 노쇼가 많은 손님은 앱 예약이 막혀 있으니 새 손님으로 바꾼다.
        const phone = again && !(profile.booking.noshowGuard && noshows >= NOSHOW_LIMIT) ? again : demoPhone();
        const prev = latest.current.find((j) => j.customerPhone === phone);
        const t = now();
        const b: Booking = {
          id: uid(), shopId: shop.id, customerPhone: phone, menuId: m.id, service: m.name, price: m.price, from: m.from, minutes: m.minutes, ...seatFields(m),
          item: prev?.item ?? pick(demoItems), request: pick(['', ...(kit?.requests ?? [])]),
          date, time, status: 'confirmed', createdAt: t, updatedAt: t,
        };
        await putB(b);
        return b;
      },
      async demoAnswerProposal(id, ok) {
        const b = findB(id);
        if (b.status !== 'proposed' || !b.proposed) return;
        if (ok && isPast(b.proposed.date, b.proposed.time)) throw new Error('제안한 시간이 이미 지났어요.');
        if (ok) return saveB(b, { status: 'confirmed', date: b.proposed.date, time: b.proposed.time, proposed: undefined, fromConfirmed: undefined, reason: undefined });
        // 확정 예약이었으면 원래 시간 그대로, 새 요청이었으면 취소
        if (b.fromConfirmed) return saveB(b, { status: 'confirmed', proposed: undefined, fromConfirmed: undefined, reason: '손님이 원래 시간을 원해요' });
        return saveB(b, { status: 'cancelled', cancelledBy: 'customer', reason: '바뀐 시간이 안 맞아요', proposed: undefined });
      },
      quotes,
      async visitQuote(id, v) {
        const q = findQ(id);
        if (q.status !== 'requested' && q.status !== 'visit') throw new Error('보러 갈 날은 견적을 보내기 전에만 잡을 수 있어요.');
        const day = ymd(new Date());
        if (!v.date || v.date < day || v.date > addDaysYmd(day, QUOTE_RULES.visitAheadDays)) throw new Error(`보러 갈 날은 오늘부터 ${QUOTE_RULES.visitAheadDays}일 안으로 골라 주세요.`);
        if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(v.time)) throw new Error('보러 갈 시간을 골라 주세요.');
        if (v.note.trim().length > QUOTE_RULES.visitNote) throw new Error(`메모는 ${QUOTE_RULES.visitNote}자까지 적을 수 있어요.`);
        if (store.quoteVisit && shop) {
          await store.quoteVisit(id, v.date, v.time, v.note);
          return reloadQuotes();
        }
        await putQ({ ...q, status: 'visit', visit: { date: v.date, time: v.time, note: v.note.trim() }, updatedAt: now() });
      },
      async sendQuote(id, d) {
        const q = findQ(id);
        if (!['requested', 'visit', 'quoted'].includes(q.status)) throw new Error('이미 끝난 견적 요청이에요.');
        const c = checkDraft(d);
        if (c.error) throw new Error(c.error);
        if (store.quoteSend && shop) {
          await store.quoteSend(id, d);
          return reloadQuotes();
        }
        await putQ(applyDraft(q, d, now()));
      },
      async declineQuote(id, reason) {
        const q = findQ(id);
        if (!['requested', 'visit', 'quoted'].includes(q.status)) throw new Error('이미 끝난 견적 요청이에요.');
        if (reason.trim().length > QUOTE_RULES.reason) throw new Error(`까닭은 ${QUOTE_RULES.reason}자까지 적을 수 있어요.`);
        if (store.quoteClose && shop) {
          await store.quoteClose(id, reason);
          return reloadQuotes();
        }
        await putQ({ ...q, status: 'declined', closedBy: 'owner', reason: reason.trim() || undefined, updatedAt: now() });
      },
      async demoQuoteRequest() {
        if (!shop) throw new Error('가게 등록이 먼저예요.');
        const t = now();
        const q: Quote = {
          id: uid(), shopId: shop.id, customerPhone: demoPhone(), title: pick(['현장 상담 요청', ind.serviceHint]), area: pick(demoItems), detail: pick(kit?.requests ?? ['사진 보시고 대략 얼마인지 알려 주세요.']),
          wantDate: addDaysYmd(ymd(new Date()), 14), photos: [], status: 'requested', items: [], createdAt: t, updatedAt: t,
        };
        await putQ(q);
        return q;
      },
      async demoQuoteAnswer(id, ok) {
        const q = findQ(id);
        if (q.status !== 'quoted') throw new Error('견적서를 보낸 요청에서만 해 볼 수 있어요.');
        if (!ok) {
          await putQ({ ...q, status: 'cancelled', closedBy: 'customer', reason: '다른 곳에서 하기로 했어요', updatedAt: now() });
          return null;
        }
        const j = await makeJob(
          { customerPhone: q.customerPhone, item: q.area || q.title, service: q.title, basePrice: q.total ?? 0, note: '' },
          acceptEvent(q),
          { quoteId: q.id },
        );
        await putQ({ ...q, status: 'accepted', jobId: j.id, updatedAt: now() });
        return j;
      },
      async demoWalkIn() {
        const m = profile.menu.length ? pick(profile.menu) : { name: ind.serviceHint, price: ind.priceHint };
        const phone = demoPhone();
        return makeJob({ customerPhone: phone, item: pick(demoItems), service: m.name, basePrice: m.price, note: '' }, `손님이 가게 QR로 접수 · ${maskKrPhone(phone)}`, { walkIn: true, minutes: 'minutes' in m ? m.minutes : 0 });
      },
    };
  }, [ready, shop, jobs, stats, tier, ownerId, store, put, edit, bookings, putB, notes, reviews, putR, quotes, putQ]);

  return <Ctx.Provider value={value}>{props.children}</Ctx.Provider>;
}

export function useBiz(): Biz {
  const c = useContext(Ctx);
  if (!c) throw new Error('useBiz는 BizProvider 안에서 써야 해요.');
  return c;
}

export const useJob = (id: string | undefined) => useBiz().jobs.find((j) => j.id === id);
