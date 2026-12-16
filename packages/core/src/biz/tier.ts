/**
 * 사장님 등급. 처음엔 2.5%, 단골을 모을수록 내려간다.
 * 단골 = 가게 QR이나 맡김 링크로 연결된 손님 수, 후기 = 맡김 결제 뒤 남긴 후기 수.
 */
export type TierId = 'basic' | 'silver' | 'gold';

export type Tier = {
  id: TierId;
  name: string;
  rate: number;
  regulars: number;
  reviews: number;
  daily: boolean;
  payoutText: string;
  perk: string;
};

export const TIERS: Tier[] = [
  { id: 'basic', name: '기본', rate: 0.025, regulars: 0, reviews: 0, daily: false, payoutText: '주 1회 정산 (매주 수요일)', perk: '입점비·월 사용료 없음' },
  { id: 'silver', name: '실버', rate: 0.02, regulars: 10, reviews: 0, daily: true, payoutText: '매일 정산 (다음 영업일 입금)', perk: '수수료 2.0% · 매일 정산' },
  { id: 'gold', name: '골드', rate: 0.015, regulars: 30, reviews: 20, daily: true, payoutText: '매일 정산 (다음 영업일 입금)', perk: '수수료 1.5% · 동네 목록 위쪽 노출 · 맡김 인증 배지' },
];

export type ShopStats = { regulars: number; reviews: number };

/**
 * 등급 숫자 세는 법 (사장님 앱·손님 앱이 같은 식을 쓴다).
 * 단골 = 맡김으로 일을 맡긴 서로 다른 손님 번호, 후기 = 맡김이 가리지 않은 후기.
 * 서버가 붙으면 서버가 이 식으로 한 번만 센다.
 */
export function statsOf(jobs: { stage: number; customerPhone: string }[], reviews: { report?: { status: string } }[]): ShopStats {
  return {
    regulars: new Set(jobs.filter((j) => j.stage >= 1).map((j) => j.customerPhone)).size,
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

/** 입금 예정일. 매일 정산은 다음 영업일(주말 건너뜀), 주 1회는 다음 수요일. 공휴일은 서버에서 다시 맞춘다. */
export function payoutDate(tier: Tier, paidAt: Date): Date {
  if (tier.daily) {
    let d = addDays(paidAt, 1);
    while (d.getDay() === 0 || d.getDay() === 6) d = addDays(d, 1);
    return d;
  }
  const gap = (3 - paidAt.getDay() + 7) % 7 || 7;
  return addDays(paidAt, gap);
}
