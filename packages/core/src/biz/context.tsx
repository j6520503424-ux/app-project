import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';

import { maskKrPhone } from '../phone';
import { industryOf } from './industries';
import { addDaysYmd, isActive, slotsFor, ymd, type Booking } from './booking';
import { withDefaults, type ShopProfile } from './profile';
import { won } from './money';
import type { BizStore } from './store';
import { payoutDate, tierOf, type ShopStats, type Tier } from './tier';
import { pendingExtra, totalOf, type Extra, type Job, type JobInput, type PhotoKind, type Shop, type ShopInput, type Stage } from './types';

const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
const now = () => new Date().toISOString();

type Biz = {
  ready: boolean;
  shop: Shop | null;
  jobs: Job[];
  stats: ShopStats;
  tier: Tier;
  saveShop: (input: ShopInput) => Promise<Shop>;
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

  bookings: Booking[];
  /** 사장님 답: 수락 · 거절(이유) · 다른 시간 제안 · 확정 뒤 취소(이유) · 노쇼 */
  decideBooking: (
    id: string,
    a: { type: 'accept' } | { type: 'decline'; reason: string } | { type: 'propose'; date: string; time: string } | { type: 'cancel'; reason: string } | { type: 'noshow' },
  ) => Promise<void>;
  /** 예약 손님이 왔을 때. 맡은 일을 만들고 그 id를 돌려준다. */
  checkIn: (bookingId: string) => Promise<Job>;
  /** 시연: 손님 앱에서 새 예약이 들어온 것처럼 */
  demoBooking: () => Promise<Booking>;
  /** 시연: 손님이 바뀐 시간에 답함 */
  demoAnswerProposal: (bookingId: string, ok: boolean) => Promise<void>;
  /** 시연: 예약 없이 온 손님이 가게 QR로 접수함 */
  demoWalkIn: () => Promise<Job>;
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

  useEffect(() => {
    let alive = true;
    (async () => {
      const s = await store.getShop(ownerId);
      const [j, st, b] = s ? await Promise.all([store.listJobs(s.id), store.stats(s.id), store.listBookings(s.id)]) : [[], { regulars: 0, reviews: 0 }, []];
      if (!alive) return;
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
  }, [ownerId, store]);

  const tier = tierOf(stats);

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
    const findB = (id: string) => {
      const b = latestB.current.find((x) => x.id === id);
      if (!b) throw new Error('예약을 찾지 못했어요.');
      return b;
    };
    const saveB = (b: Booking, p: Partial<Booking>) => putB({ ...b, ...p, updatedAt: now() });
    const ind = industryOf(shop?.industry);
    const demoItems = shop?.industry === 'carwash' || shop?.industry === 'car'
      ? ['스포티지 · 45거 1122', '레이 · 67너 3344', 'G80 · 89더 5566', '셀토스 · 12러 7788', '봉고 · 34머 9900']
      : [ind.itemHint];
    const demoPhone = () => '010' + String(Math.floor(10000000 + Math.random() * 89999999));
    const pick = <T,>(a: T[]) => a[Math.floor(Math.random() * a.length)];
    return {
      ready,
      shop,
      jobs,
      stats,
      tier,
      async saveShop(input) {
        const s: Shop = shop ? { ...shop, ...input } : { ...input, id: uid(), ownerId, createdAt: now() };
        await store.saveShop(s);
        setShop(s);
        return s;
      },
      profile: withDefaults(shop?.profile),
      async saveProfile(p) {
        const cur = shopRef.current;
        if (!cur) throw new Error('가게 등록이 먼저예요.');
        const s: Shop = { ...cur, profile: { ...withDefaults(cur.profile), ...p } };
        shopRef.current = s;
        await store.saveShop(s);
        setShop(s);
      },
      createJob: (input) => makeJob(input, `접수 · ${maskKrPhone(input.customerPhone)} 손님`),
      addPhotos: (jobId, kind, uris) =>
        edit(jobId, (j) => ({ ...j, photos: [...j.photos, ...uris.map((uri) => ({ id: uid(), uri, kind, at: now() }))] })),
      advance: (jobId) =>
        edit(jobId, (j) => {
          const st = industryOf(shop?.industry).stages;
          if (j.stage >= 3) return j;
          if (j.stage === 0 && !j.photos.some((p) => p.kind === 'before')) throw new Error('맡을 때 사진을 1장 이상 찍어 주세요.');
          if (j.stage === 2 && pendingExtra(j)) throw new Error('손님이 추가 작업에 답하면 완료할 수 있어요.');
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
          const payment = { total, rate: tier.rate, fee, payout: total - fee, paidAt: paidAt.toISOString(), payoutOn: payoutDate(tier, paidAt).toISOString() };
          return ev({ ...j, stage: 4, payment }, `결제 완료 ${won(total)} · ${industryOf(shop?.industry).stages[4]}`);
        }),
      bookings,
      async decideBooking(id, a) {
        const b = findB(id);
        if (a.type === 'accept') {
          if (b.status !== 'requested') throw new Error('이미 답한 예약이에요.');
          return saveB(b, { status: 'confirmed' });
        }
        if (a.type === 'decline') {
          if (b.status !== 'requested') throw new Error('이미 답한 예약이에요.');
          return saveB(b, { status: 'declined', reason: a.reason });
        }
        if (a.type === 'propose') {
          if (b.status !== 'requested') throw new Error('이미 답한 예약이에요.');
          return saveB(b, { status: 'proposed', proposed: { date: a.date, time: a.time } });
        }
        if (a.type === 'cancel') {
          if (!isActive(b)) throw new Error('이미 끝난 예약이에요.');
          return saveB(b, { status: 'cancelled', reason: a.reason, cancelledBy: 'owner' });
        }
        if (b.status !== 'confirmed') throw new Error('확정된 예약만 노쇼로 바꿀 수 있어요.');
        return saveB(b, { status: 'noshow' });
      },
      async checkIn(bookingId) {
        const b = findB(bookingId);
        if (b.status !== 'confirmed') throw new Error('확정된 예약만 접수할 수 있어요.');
        const j = await makeJob(
          { customerPhone: b.customerPhone, item: b.item, service: b.service, basePrice: b.price, note: b.request },
          `예약 손님 도착 · ${maskKrPhone(b.customerPhone)} · ${b.time} 예약`,
          { bookingId: b.id },
        );
        await saveB(b, { status: 'done', jobId: j.id });
        return j;
      },
      async demoBooking() {
        if (!shop) throw new Error('가게 등록이 먼저예요.');
        const m = profile.menu.length ? pick(profile.menu) : { id: undefined, name: ind.serviceHint, price: ind.priceHint, from: false, minutes: 60 };
        let date = '';
        let time = '';
        for (let d = 0; d < 7 && !time; d++) {
          const day = addDaysYmd(ymd(new Date()), d === 0 ? 1 : d);
          const free = slotsFor(profile, day, latestB.current).filter((x) => x.left > 0);
          if (free.length) {
            date = day;
            time = pick(free).time;
          }
        }
        if (!time) throw new Error('예약 받을 빈 시간이 없어요. 영업시간이나 예약 설정을 확인해 주세요.');
        const t = now();
        const b: Booking = {
          id: uid(), shopId: shop.id, customerPhone: demoPhone(), menuId: m.id, service: m.name, price: m.price, from: m.from, minutes: m.minutes,
          item: pick(demoItems), request: pick(['', '오후에 바로 찾아가야 해요', '실내 냄새가 좀 나요', '처음 가 봐요. 주차 되나요?']),
          date, time, status: profile.booking.auto ? 'confirmed' : 'requested', createdAt: t, updatedAt: t,
        };
        await putB(b);
        return b;
      },
      async demoAnswerProposal(id, ok) {
        const b = findB(id);
        if (b.status !== 'proposed' || !b.proposed) return;
        await saveB(b, ok ? { status: 'confirmed', date: b.proposed.date, time: b.proposed.time, proposed: undefined } : { status: 'cancelled', cancelledBy: 'customer', reason: '바뀐 시간이 안 맞아요' });
      },
      async demoWalkIn() {
        const m = profile.menu.length ? pick(profile.menu) : { name: ind.serviceHint, price: ind.priceHint };
        const phone = demoPhone();
        return makeJob({ customerPhone: phone, item: pick(demoItems), service: m.name, basePrice: m.price, note: '' }, `손님이 가게 QR로 접수 · ${maskKrPhone(phone)}`);
      },
    };
  }, [ready, shop, jobs, stats, tier, ownerId, store, put, edit, bookings, putB]);

  return <Ctx.Provider value={value}>{props.children}</Ctx.Provider>;
}

export function useBiz(): Biz {
  const c = useContext(Ctx);
  if (!c) throw new Error('useBiz는 BizProvider 안에서 써야 해요.');
  return c;
}

export const useJob = (id: string | undefined) => useBiz().jobs.find((j) => j.id === id);
