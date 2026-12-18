/**
 * 사장님 등급. 수수료는 카드 결제 수수료(결제대행사)까지 포함한 값이다. 처음엔 5%, 단골을 모을수록 내려간다.
 * 카드 수수료는 맡김이 이 안에서 낸다 (카드 요율이 낮을 때 남는 차액은 맡김 몫).
 * 단골 = 맡김으로 결제한 서로 다른 손님 수 (사장님 본인·전액 환불 제외), 후기 = 맡김 결제 뒤 남긴 후기 수.
 */
export type TierId = 'basic' | 'silver' | 'gold';

export type Tier = {
  id: TierId;
  name: string;
  rate: number;
  regulars: number;
  reviews: number;
  payoutText: string;
  perk: string;
};

/** 정산은 모든 등급이 2주에 한 번(격주 수요일). 이체 수수료를 한 번에 묶어 줄이려고. */
export const PAYOUT_TEXT = '2주에 한 번 정산 (격주 수요일)';

export const TIERS: Tier[] = [
  { id: 'basic', name: '기본', rate: 0.05, regulars: 0, reviews: 0, payoutText: PAYOUT_TEXT, perk: '입점비·월 사용료 없음 · 카드 수수료 포함' },
  { id: 'silver', name: '실버', rate: 0.045, regulars: 10, reviews: 0, payoutText: PAYOUT_TEXT, perk: '수수료 4.5% (카드 수수료 포함)' },
  { id: 'gold', name: '골드', rate: 0.04, regulars: 30, reviews: 20, payoutText: PAYOUT_TEXT, perk: '수수료 4.0% (카드 수수료 포함) · 맡김 인증 배지' },
];

/** 사전 신청 혜택처럼 가게에 따로 붙은 요율. until: 끝나는 때 (첫 결제 + 1년, 아직 결제 전이면 없음) */
export type Promo = { rate: number; until?: string; why?: string; founding?: number; years?: number };
export type ShopStats = { regulars: number; reviews: number; promo?: Promo };

/** 사전 신청 마감 · 혜택 (사이트·약관·DB 와 같은 값) */
export const PREREG_PROMO = { rate: 0.04, deadline: '2027-01-18', years: 1 } as const;

/** 창립 가게: 업종별 선착순 자리 · 맡김 몫 0원, 카드 수수료만 (DB founding_cap·founding_rate·founding_years 와 같은 값) */
export const FOUNDING = { cap: 10, rate: 0.032, years: 1 } as const;

/** "2028년 1월 5일까지" · 아직 결제 전이면 "첫 결제부터 1년" */
export function promoLeft(p: Promo): string {
  if (!p.until) return `첫 결제부터 ${p.years ?? PREREG_PROMO.years}년`;
  const d = new Date(p.until);
  return `${d.getFullYear()}년 ${d.getMonth() + 1}월 ${d.getDate()}일까지`;
}

/** 지금 실제로 쓰는 등급·요율: 혜택이 살아 있고 등급 요율보다 낮으면 혜택 요율 */
export function effectiveTier(s: ShopStats, now = new Date()): Tier & { promo?: Promo } {
  const t = tierOf(s);
  const p = s.promo;
  if (p && p.rate < t.rate && (!p.until || new Date(p.until).getTime() > now.getTime())) return { ...t, name: p.why || '사전 신청 혜택', rate: p.rate, promo: p };
  return t;
}

/**
 * 등급 숫자 세는 법 (사장님 앱·손님 앱이 같은 식을 쓴다).
 * 단골 = 맡김으로 결제한 서로 다른 손님 번호 (전액 환불된 결제는 빼요), 후기 = 맡김이 가리지 않은 후기.
 * 서버가 붙으면 서버가 이 식으로 한 번만 센다 (사장님 본인 번호도 뺀다).
 */
export function statsOf(
  jobs: { customerPhone: string; payment?: { total: number; refunded?: number } }[],
  reviews: { report?: { status: string } }[],
): ShopStats {
  return {
    regulars: new Set(jobs.filter((j) => j.payment && (j.payment.refunded ?? 0) < j.payment.total).map((j) => j.customerPhone)).size,
    reviews: reviews.filter((r) => r.report?.status !== 'hidden').length,
  };
}

export function tierOf(s: ShopStats): Tier {
  let t = TIERS[0];
  for (const x of TIERS) if (s.regulars >= x.regulars && s.reviews >= x.reviews) t = x;
  return t;
}

/** 다음 등급까지 남은 것. 골드면 null. */
export function nextTierOf(s: ShopStats): { tier: Tier; needs: string[]; progress: number } | null {
  const cur = tierOf(s);
  const next = TIERS[TIERS.indexOf(cur) + 1];
  if (!next) return null;
  const needs: string[] = [];
  if (s.regulars < next.regulars) needs.push(`단골 ${next.regulars - s.regulars}명`);
  if (s.reviews < next.reviews) needs.push(`후기 ${next.reviews - s.reviews}개`);
  const parts = [Math.min(1, s.regulars / next.regulars)];
  if (next.reviews) parts.push(Math.min(1, s.reviews / next.reviews));
  return { tier: next, needs, progress: Math.min(...parts) };
}

const addDays = (d: Date, n: number) => {
  const x = new Date(d);
  x.setDate(x.getDate() + n);
  x.setHours(0, 0, 0, 0);
  return x;
};

/** 정산일 기준: 2026년 1월 7일(수)부터 14일마다. */
const PAYOUT_ANCHOR = new Date(2026, 0, 7);

/**
 * 입금 예정일: 결제한 다음 날부터 따져 가장 가까운 정산 수요일(격주). 등급과 상관없이 같다.
 * 공휴일은 서버에서 다시 맞춘다.
 */
export function payoutDate(paidAt: Date): Date {
  const d = addDays(paidAt, 1);
  const diff = Math.round((d.getTime() - PAYOUT_ANCHOR.getTime()) / 86400000);
  return addDays(d, (((-diff) % 14) + 14) % 14);
}
