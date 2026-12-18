import { storage as AsyncStorage } from '../storage';

import type { Booking } from './booking';
import type { Quote, QuoteDraft } from './quote';
import type { Review } from './reviews';
import { statsOf } from './tier';
import type { IndustryId } from './industries';
import type { AddressHit, Job, Shop } from './types';

type Seed = (ownerId: string, industry?: IndustryId) => { shop: Shop; jobs: Job[]; bookings: Booking[]; notes?: Notes; reviews?: Review[]; quotes?: Quote[] };

/** 손님 메모: 번호 → 사장님만 보는 메모 */
export type Notes = Record<string, string>;

/** 시연 데이터 모양이 바뀌면 올린다. 예전 시연 가게는 새 시연 데이터로 바뀐다. */
export const SEED_VERSION = 11;

/**
 * 가게·맡은 일 저장소. 지금은 폰 안(AsyncStorage)에 저장하고,
 * 실제 문자 인증이 붙으면 같은 모양의 Supabase 저장소로 바꾼다 (supabase/migrations 참고).
 */
export interface BizStore {
  getShop(ownerId: string): Promise<Shop | null>;
  saveShop(shop: Shop): Promise<void>;
  listJobs(shopId: string): Promise<Job[]>;
  saveJob(job: Job): Promise<void>;
  listBookings(shopId: string): Promise<Booking[]>;
  saveBooking(b: Booking): Promise<void>;
  /** 손님 메모 (사장님만 봄) */
  getNotes(shopId: string): Promise<Notes>;
  saveNote(shopId: string, phone: string, memo: string): Promise<void>;
  /** 손님 후기 (손님 앱에서 쓰고, 사장님은 답글·신고만) */
  listReviews(shopId: string): Promise<Review[]>;
  saveReview(r: Review): Promise<void>;
  /** 손님 견적 요청 (최근이 앞). 시연판은 saveQuote 로 바꾸고, 실제 서버는 아래 quote* 함수로 바꾼다 */
  listQuotes(shopId: string): Promise<Quote[]>;
  saveQuote(q: Quote): Promise<void>;
  /** 실제 서버: 보러 갈 날 잡기 · 견적서 보내기(합계를 돌려준다) · 거절 */
  quoteVisit?(quoteId: string, date: string, time: string, note: string): Promise<void>;
  quoteSend?(quoteId: string, d: QuoteDraft): Promise<number>;
  quoteClose?(quoteId: string, reason: string): Promise<void>;
  /** 가게 QR·링크로 연결된 손님 수, 후기 수 */
  stats(shopId: string): Promise<{ regulars: number; reviews: number }>;
  /** 실제 서버 저장소면 true: 결제·손님 답은 서버가 바꾸고, 앱은 refreshMs 마다 새로 불러온다 */
  live?: boolean;
  refreshMs?: number;
  /** 실제 서버: 환불 요청에 답 · 먼저 환불 (서버가 결제를 취소하고 정산에서 뺀다) */
  answerRefund?(refundId: string, action: 'refund' | 'redo' | 'decline', amount: number, note: string): Promise<void>;
  ownerRefund?(jobId: string, amount: number, reason: string): Promise<void>;
  /** 예약 손님 도착 → 서버가 맡은 일을 만들고 그 id를 돌려준다 */
  checkIn?(bookingId: string): Promise<string>;
  /** 가게 QR 접수를 맡기 전에 지운다 (잘못 들어온 접수) */
  dropWalkIn(job: Job): Promise<void>;
  /** 실제 서버: 결제 요청 다시 보내기 · 맡김 밖에서 받고 닫기 · 추가 작업 요청 거두기 (시연판은 앱 안에서 바꾼다) */
  remindPay?(jobId: string): Promise<void>;
  closeOffline?(jobId: string): Promise<void>;
  withdrawExtra?(extraId: string): Promise<void>;
  /** 실제 서버: 주소 검색 (카카오 로컬). 시연판에는 없어서 주소를 직접 적는다. */
  searchAddress?(q: string): Promise<AddressHit[]>;
  /** 시연판만: 다른 업종의 시연 가게로 바꾼다 (지금 시연 데이터는 지워진다) */
  reseed?(ownerId: string, industry: IndustryId): Promise<void>;
}

const k = (...p: string[]) => ['matgim-biz', ...p].join(':');

/** seed: 가게가 없을 때 채워 넣을 시연 데이터 (가게 등록 건너뛰기용). */
export function createLocalBizStore(opts: { seed?: Seed } = {}): BizStore {
  const read = async <T,>(key: string, fallback: T): Promise<T> => {
    const v = await AsyncStorage.getItem(key);
    return v ? (JSON.parse(v) as T) : fallback;
  };
  const plant = async (ownerId: string, industry: IndustryId | null) => {
    const d = opts.seed!(ownerId, industry ?? undefined);
    await AsyncStorage.setItem(k('jobs', d.shop.id), JSON.stringify(d.jobs));
    await AsyncStorage.setItem(k('bookings', d.shop.id), JSON.stringify(d.bookings));
    await AsyncStorage.setItem(k('notes', d.shop.id), JSON.stringify(d.notes ?? {}));
    await AsyncStorage.setItem(k('reviews', d.shop.id), JSON.stringify(d.reviews ?? []));
    await AsyncStorage.setItem(k('quotes', d.shop.id), JSON.stringify(d.quotes ?? []));
    await AsyncStorage.setItem(k('shop', ownerId), JSON.stringify(d.shop));
    return d.shop;
  };
  return {
    async getShop(ownerId) {
      const shop = await read<Shop | null>(k('shop', ownerId), null);
      // 예전 시연 데이터는 새 시연 데이터로 바꾼다.
      const stale = !!shop && !!opts.seed && shop.id.startsWith('demo-shop-') && shop.seed !== SEED_VERSION;
      if ((shop && !stale) || !opts.seed) return shop;
      return plant(ownerId, (await AsyncStorage.getItem(k('demo-industry', ownerId))) as IndustryId | null);
    },
    ...(opts.seed
      ? {
          async reseed(ownerId: string, industry: IndustryId) {
            await AsyncStorage.setItem(k('demo-industry', ownerId), industry);
            await plant(ownerId, industry);
          },
        }
      : {}),
    saveShop: (shop) => AsyncStorage.setItem(k('shop', shop.ownerId), JSON.stringify(shop)),
    listJobs: (shopId) => read<Job[]>(k('jobs', shopId), []),
    async saveJob(job) {
      const all = await read<Job[]>(k('jobs', job.shopId), []);
      const i = all.findIndex((j) => j.id === job.id);
      if (i >= 0) all[i] = job;
      else all.unshift(job);
      await AsyncStorage.setItem(k('jobs', job.shopId), JSON.stringify(all));
    },
    async dropWalkIn(job) {
      const all = await read<Job[]>(k('jobs', job.shopId), []);
      await AsyncStorage.setItem(k('jobs', job.shopId), JSON.stringify(all.filter((j) => j.id !== job.id)));
    },
    listBookings: (shopId) => read<Booking[]>(k('bookings', shopId), []),
    async saveBooking(b) {
      const all = await read<Booking[]>(k('bookings', b.shopId), []);
      const i = all.findIndex((x) => x.id === b.id);
      if (i >= 0) all[i] = b;
      else all.unshift(b);
      await AsyncStorage.setItem(k('bookings', b.shopId), JSON.stringify(all));
    },
    getNotes: (shopId) => read<Notes>(k('notes', shopId), {}),
    async saveNote(shopId, phone, memo) {
      const all = await read<Notes>(k('notes', shopId), {});
      if (memo.trim()) all[phone] = memo.trim();
      else delete all[phone];
      await AsyncStorage.setItem(k('notes', shopId), JSON.stringify(all));
    },
    listReviews: (shopId) => read<Review[]>(k('reviews', shopId), []),
    async saveReview(r) {
      const all = await read<Review[]>(k('reviews', r.shopId), []);
      const i = all.findIndex((x) => x.id === r.id);
      if (i >= 0) all[i] = r;
      else all.unshift(r);
      await AsyncStorage.setItem(k('reviews', r.shopId), JSON.stringify(all));
    },
    listQuotes: (shopId) => read<Quote[]>(k('quotes', shopId), []),
    async saveQuote(q) {
      const all = await read<Quote[]>(k('quotes', q.shopId), []);
      const i = all.findIndex((x) => x.id === q.id);
      if (i >= 0) all[i] = q;
      else all.unshift(q);
      await AsyncStorage.setItem(k('quotes', q.shopId), JSON.stringify(all));
    },
    async stats(shopId) {
      // 시연판: 맡김으로 결제한 서로 다른 손님 번호를 단골로 센다.
      const jobs = await read<Job[]>(k('jobs', shopId), []);
      const reviews = await read<Review[]>(k('reviews', shopId), []);
      return statsOf(jobs, reviews);
    },
  };
}
