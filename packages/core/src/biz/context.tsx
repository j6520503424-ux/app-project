import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';

import { maskKrPhone } from '../phone';
import { industryOf } from './industries';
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
  createJob: (input: JobInput) => Promise<Job>;
  addPhotos: (jobId: string, kind: PhotoKind, uris: string[]) => Promise<void>;
  /** 다음 단계로. 1 기록 보내기 · 2 작업 시작 · 3 완료 알림 */
  advance: (jobId: string) => Promise<void>;
  requestExtra: (jobId: string, x: Pick<Extra, 'title' | 'amount' | 'reason' | 'alt' | 'photoUri'>) => Promise<void>;
  /** 손님 쪽 응답. 손님 앱이 붙기 전에는 시연 버튼에서만 부른다. */
  answerExtra: (jobId: string, extraId: string, ok: boolean) => Promise<void>;
  /** 손님 결제 완료. 손님 앱·PG가 붙기 전에는 시연 버튼에서만 부른다. */
  markPaid: (jobId: string) => Promise<void>;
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

  useEffect(() => {
    let alive = true;
    (async () => {
      const s = await store.getShop(ownerId);
      const [j, st] = s ? await Promise.all([store.listJobs(s.id), store.stats(s.id)]) : [[], { regulars: 0, reviews: 0 }];
      if (!alive) return;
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

  const value = useMemo<Biz>(() => {
    const ev = (j: Job, text: string): Job => ({ ...j, events: [...j.events, { at: now(), text }] });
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
      async createJob(input) {
        if (!shop) throw new Error('가게 등록이 먼저예요.');
        const t = now();
        const j: Job = { ...input, id: uid(), shopId: shop.id, stage: 0, photos: [], extras: [], events: [{ at: t, text: `접수 · ${maskKrPhone(input.customerPhone)} 손님` }], createdAt: t, updatedAt: t };
        await put(j);
        return j;
      },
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
    };
  }, [ready, shop, jobs, stats, tier, ownerId, store, put, edit]);

  return <Ctx.Provider value={value}>{props.children}</Ctx.Provider>;
}

export function useBiz(): Biz {
  const c = useContext(Ctx);
  if (!c) throw new Error('useBiz는 BizProvider 안에서 써야 해요.');
  return c;
}

export const useJob = (id: string | undefined) => useBiz().jobs.find((j) => j.id === id);
