import { storage as AsyncStorage } from '../storage';

import type { Booking } from './booking';
import type { Job, Shop } from './types';

type Seed = (ownerId: string) => { shop: Shop; jobs: Job[]; bookings: Booking[] };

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
  /** 가게 QR·링크로 연결된 손님 수, 후기 수 */
  stats(shopId: string): Promise<{ regulars: number; reviews: number }>;
}

const k = (...p: string[]) => ['matgim-biz', ...p].join(':');

/** seed: 가게가 없을 때 채워 넣을 시연 데이터 (가게 등록 건너뛰기용). */
export function createLocalBizStore(opts: { seed?: Seed } = {}): BizStore {
  const read = async <T,>(key: string, fallback: T): Promise<T> => {
    const v = await AsyncStorage.getItem(key);
    return v ? (JSON.parse(v) as T) : fallback;
  };
  return {
    async getShop(ownerId) {
      const shop = await read<Shop | null>(k('shop', ownerId), null);
      // 예전 시연 데이터(가게 꾸미기·예약 전)는 새 시연 데이터로 바꾼다.
      const stale = !!shop && !!opts.seed && shop.id.startsWith('demo-shop-') && !shop.profile;
      if ((shop && !stale) || !opts.seed) return shop;
      const d = opts.seed(ownerId);
      await AsyncStorage.setItem(k('jobs', d.shop.id), JSON.stringify(d.jobs));
      await AsyncStorage.setItem(k('bookings', d.shop.id), JSON.stringify(d.bookings));
      await AsyncStorage.setItem(k('shop', ownerId), JSON.stringify(d.shop));
      return d.shop;
    },
    saveShop: (shop) => AsyncStorage.setItem(k('shop', shop.ownerId), JSON.stringify(shop)),
    listJobs: (shopId) => read<Job[]>(k('jobs', shopId), []),
    async saveJob(job) {
      const all = await read<Job[]>(k('jobs', job.shopId), []);
      const i = all.findIndex((j) => j.id === job.id);
      if (i >= 0) all[i] = job;
      else all.unshift(job);
      await AsyncStorage.setItem(k('jobs', job.shopId), JSON.stringify(all));
    },
    listBookings: (shopId) => read<Booking[]>(k('bookings', shopId), []),
    async saveBooking(b) {
      const all = await read<Booking[]>(k('bookings', b.shopId), []);
      const i = all.findIndex((x) => x.id === b.id);
      if (i >= 0) all[i] = b;
      else all.unshift(b);
      await AsyncStorage.setItem(k('bookings', b.shopId), JSON.stringify(all));
    },
    async stats(shopId) {
      // 손님 앱 연결 전: 맡김으로 일을 맡긴 서로 다른 손님 번호를 단골로 센다. 후기는 손님 앱에서 쌓인다.
      const jobs = await read<Job[]>(k('jobs', shopId), []);
      return { regulars: new Set(jobs.filter((j) => j.stage >= 1).map((j) => j.customerPhone)).size, reviews: 0 };
    },
  };
}
