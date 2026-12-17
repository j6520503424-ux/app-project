/**
 * 맡김 포인트 규칙.
 *
 * - 1P = 1원. 포인트로 깎인 돈은 맡김이 채워서 가게에 입금한다 (가게 입금액은 그대로).
 * - 후기 포인트는 결제 7일 뒤에 쓸 수 있게 된다 (바로 환불하고 포인트만 챙기는 것 막기).
 * - 쌓인 날부터 1년이 지나면 사라진다. 쓸 때는 먼저 사라질 포인트부터 쓴다.
 * - 한 번 결제에 결제 금액의 절반, 그리고 5,000P까지만 쓸 수 있다.
 *
 * 내역(PointLine)만 저장하고, 지금 쓸 수 있는 포인트·적립 예정·사라질 포인트는 여기서 계산한다.
 */
export type PointLine = {
  at: string;
  text: string;
  /** + 적립·환불로 돌려받음, − 사용·회수 */
  amount: number;
  /** 적립: 이때부터 쓸 수 있음 (없으면 at) */
  availableAt?: string;
  /** 적립: 이때 사라짐 (없으면 at + 1년) */
  expiresAt?: string;
};

export const POINT_RULES = {
  /** 후기 포인트가 들어오기까지 (결제일부터) */
  vestDays: 7,
  /** 쌓인 날부터 쓸 수 있는 기간 */
  expireDays: 365,
  /** 한 번 결제에 결제 금액의 이 비율까지 */
  maxRate: 0.5,
  /** 한 번 결제에 이 포인트까지 */
  maxPerPay: 5000,
  /** 사라지기 이만큼 전부터 알려 줌 */
  warnDays: 30,
} as const;

const DAY = 86400000;
const plusDays = (iso: string, n: number) => new Date(new Date(iso).getTime() + n * DAY).toISOString();

/** 후기 포인트가 들어오는 날: 결제 7일 뒤 (후기를 그보다 늦게 쓰면 쓴 날) */
export const vestAt = (paidAt: string, wroteAt: string) => {
  const v = plusDays(paidAt, POINT_RULES.vestDays);
  return v > wroteAt ? v : wroteAt;
};

/** 적립 한 줄 만들기 */
export const earnLine = (text: string, amount: number, at: string, availableAt = at): PointLine => ({
  at,
  text,
  amount,
  availableAt,
  expiresAt: plusDays(availableAt, POINT_RULES.expireDays),
});

type Lot = { line: PointLine; from: string; until: string; left: number };

export type PointState = {
  /** 지금 쓸 수 있는 포인트 */
  available: number;
  /** 아직 안 들어온 포인트 (들어오는 날 순) */
  pending: { text: string; amount: number; availableAt: string }[];
  /** 곧 사라질 포인트 (30일 안, 사라지는 날 순) */
  expiring: { amount: number; expiresAt: string }[];
  /** 이미 사라진 포인트 (내역에 보여 주기용, 최근이 앞) */
  expired: PointLine[];
};

/** 내역으로 지금 상태 계산. 사용은 그때 쓸 수 있던 것 중 먼저 사라질 것부터 깎는다. */
export function pointState(log: PointLine[], now: Date = new Date()): PointState {
  const nowIso = now.toISOString();
  const lines = [...log].sort((a, b) => a.at.localeCompare(b.at));
  const lots: Lot[] = [];
  // 가진 것보다 많이 빠진 포인트(환불로 회수 등)는 앞으로 들어올 포인트에서 뺀다
  let debt = 0;
  for (const l of lines) {
    if (l.amount > 0) {
      const from = l.availableAt ?? l.at;
      const take = Math.min(debt, l.amount);
      debt -= take;
      lots.push({ line: l, from, until: l.expiresAt ?? plusDays(from, POINT_RULES.expireDays), left: l.amount - take });
      continue;
    }
    let need = -l.amount;
    const usable = lots.filter((x) => x.left > 0 && x.from <= l.at && x.until > l.at).sort((a, b) => a.until.localeCompare(b.until));
    for (const x of usable) {
      if (need <= 0) break;
      const take = Math.min(x.left, need);
      x.left -= take;
      need -= take;
    }
    debt += need;
  }
  const warnUntil = plusDays(nowIso, POINT_RULES.warnDays);
  const live = lots.filter((x) => x.left > 0 && x.until > nowIso);
  return {
    available: live.filter((x) => x.from <= nowIso).reduce((a, x) => a + x.left, 0),
    pending: live
      .filter((x) => x.from > nowIso)
      .sort((a, b) => a.from.localeCompare(b.from))
      .map((x) => ({ text: x.line.text, amount: x.left, availableAt: x.from })),
    expiring: live
      .filter((x) => x.from <= nowIso && x.until <= warnUntil)
      .sort((a, b) => a.until.localeCompare(b.until))
      .map((x) => ({ amount: x.left, expiresAt: x.until })),
    expired: lots
      .filter((x) => x.left > 0 && x.until <= nowIso)
      .map((x) => ({ at: x.until, text: `기간이 지나 사라짐 · ${x.line.text}`, amount: -x.left }))
      .sort((a, b) => b.at.localeCompare(a.at)),
  };
}

/** 이번 결제에 쓸 수 있는 최대 포인트 */
export const maxPointsFor = (total: number, available: number) =>
  Math.max(0, Math.min(available, Math.floor(total * POINT_RULES.maxRate), POINT_RULES.maxPerPay));
