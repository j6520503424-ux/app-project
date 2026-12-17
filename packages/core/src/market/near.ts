import { addDaysYmd, slotsFor, ymd } from '../biz/booking';
import { openState, withDefaults } from '../biz/profile';
import { reviewSummary } from '../biz/reviews';
import type { MarketShop } from './seed';

/** 위도·경도 */
export type LatLng = { lat: number; lng: number };

/** 두 곳 사이 거리 (km, 지구를 공으로 보고 계산) */
export function kmBetween(a: LatLng, b: LatLng) {
  const r = Math.PI / 180;
  const dLat = (b.lat - a.lat) * r;
  const dLng = (b.lng - a.lng) * r;
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(a.lat * r) * Math.cos(b.lat * r) * Math.sin(dLng / 2) ** 2;
  return 2 * 6371 * Math.asin(Math.min(1, Math.sqrt(h)));
}

/** 가게까지 거리. 가게 위치를 아직 모르면 undefined */
export const kmTo = (here: LatLng | undefined, m: MarketShop) =>
  here && m.shop.lat != null && m.shop.lng != null ? kmBetween(here, { lat: m.shop.lat, lng: m.shop.lng }) : undefined;

/** "350m" · "1.2km" · "12km" */
export function distText(km: number) {
  if (km < 1) return `${Math.max(10, Math.round((km * 1000) / 10) * 10)}m`;
  if (km < 10) return `${km.toFixed(1)}km`;
  return `${Math.round(km)}km`;
}

/** 오늘(또는 내일까지) 예약할 수 있는 빈 시간이 있는지 */
export function bookableSoon(m: MarketShop, days = 1, now = new Date()) {
  const p = withDefaults(m.shop.profile);
  if (!p.menu.length) return false;
  for (let i = 0; i < days; i++) {
    const d = addDaysYmd(ymd(now), i);
    if (slotsFor(p, d, m.bookings).some((x) => x.left > 0)) return true;
  }
  return false;
}

/** 새로 연 가게로 보는 기간 */
export const NEW_DAYS = 30;
export const isNewShop = (m: MarketShop, now = Date.now()) => now - new Date(m.shop.createdAt).getTime() < NEW_DAYS * 86400000;

/** 손님에게 보여 주는 추천순 기준 (앱 '추천순은 이렇게 정해요'에 그대로 나온다) */
export const REC_RULES = [
  '내 위치를 켜면 가까운 가게일수록 위에 와요.',
  '지금 영업 중이거나 오늘 예약할 수 있는 가게가 위에 와요.',
  '별점과 후기를 봐요. 후기가 몇 개 안 되면 별점을 평균 쪽으로 낮춰 봐서, 후기 1개짜리 5점이 1등 하지 않게 해요.',
  `새로 들어온 가게는 ${NEW_DAYS}일 동안 조금 더 위에 보여요.`,
  '점수가 비슷한 가게끼리는 날마다 순서를 바꿔서, 여러 가게가 돌아가며 위에 보여요. 같은 날에는 순서가 그대로예요.',
  '광고비나 등급(수수료)은 추천순에 쓰지 않아요.',
] as const;

/** 문자열 → 0~1 사이 고른 수 (같은 입력이면 늘 같은 값) */
function unit(s: string) {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
  h ^= h >>> 13;
  h = Math.imul(h, 0x5bd1e995);
  h ^= h >>> 15;
  return (h >>> 0) / 4294967296;
}

export type RecContext = {
  /** 손님 위치 (켰을 때만) */
  here?: LatLng;
  /** 손님마다 섞는 순서가 다르게 (로그인 id 등). 같은 손님·같은 날이면 순서가 그대로 */
  seed: string;
  now?: Date;
};

/**
 * 추천 점수 (클수록 위). 기준은 REC_RULES 와 같다.
 *  가까움 0~0.45 (위치 켰을 때) · 지금 이용 0~0.2 · 믿을 만함 0~0.3 · 새 가게 0~0.1 · 섞기 0~0.06
 *  위치를 안 켰으면 가까움 몫을 나머지에 나눠 준다.
 */
export function recScore(m: MarketShop, ctx: RecContext, prior: number) {
  const now = ctx.now ?? new Date();
  const p = withDefaults(m.shop.profile);
  const km = kmTo(ctx.here, m);
  // 3km면 0.5, 10km면 0.23 정도. 위치를 모르는 가게는 멀리 있는 것처럼
  const near = ctx.here ? (km === undefined ? 0.05 : 1 / (1 + km / 3)) : 0;
  const avail = openState(p.hours, now).open ? 1 : bookableSoon(m, 1, now) ? 0.7 : 0.2;
  // 베이지안 평균: 후기 5개만큼 평균(prior)을 섞어 본다
  const sum = reviewSummary(m.reviews);
  const C = 5;
  const bayes = (C * prior + sum.avg * sum.count) / (C + sum.count);
  const trust = Math.max(0, (bayes - 1) / 4) * 0.8 + Math.min(1, Math.log1p(sum.count) / Math.log1p(50)) * 0.2;
  const ageDays = (now.getTime() - new Date(m.shop.createdAt).getTime()) / 86400000;
  const fresh = ageDays < NEW_DAYS ? 1 - Math.max(0, ageDays) / NEW_DAYS : 0;
  const jitter = unit(`${ctx.seed}|${ymd(now)}|${m.shop.id}`);
  const w = ctx.here ? { near: 0.45, avail: 0.2, trust: 0.3, fresh: 0.1 } : { near: 0, avail: 0.35, trust: 0.5, fresh: 0.12 };
  return w.near * near + w.avail * avail + w.trust * trust + w.fresh * fresh + 0.06 * jitter;
}

/** 모든 가게 후기의 평균 별점 (후기가 거의 없으면 4.5로 본다) */
export function priorRating(shops: MarketShop[]) {
  let n = 0;
  let total = 0;
  for (const m of shops) {
    const s = reviewSummary(m.reviews);
    n += s.count;
    total += s.avg * s.count;
  }
  return n >= 20 ? total / n : 4.5;
}

/** 추천순으로 줄 세우기 */
export function byRecommend(list: MarketShop[], ctx: RecContext, all: MarketShop[] = list) {
  const prior = priorRating(all);
  const score = new Map(list.map((m) => [m.shop.id, recScore(m, ctx, prior)]));
  return [...list].sort((a, b) => score.get(b.shop.id)! - score.get(a.shop.id)! || a.shop.id.localeCompare(b.shop.id));
}
