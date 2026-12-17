/**
 * 환불 규칙 (site/refund.html · supabase/migrations/20261228000000_refunds.sql 과 같은 계산).
 *
 * - 결제한 지 3개월 안에 손님이 앱에서 요청한다. 가게가 3일 안에 답하지 않으면 맡김이 살펴본다.
 * - 돌려줄 금액은 '그 일의 합계' 기준. 카드 등으로 낸 돈부터 돌려주고, 모자라면 포인트로 돌려준다.
 * - 수수료는 남은 금액으로 다시 계산한다. 가게 정산에서는 (환불 금액 − 돌려준 수수료)를 뺀다.
 */
import { commas, won } from './money';
import { paidOf, type Job, type Payment, type Refund, type RefundStatus } from './types';

export const REFUND_RULES = {
  /** 결제하고 이 달 수 안에 앱에서 요청 */
  askMonths: 3,
  /** 가게가 답할 기한 (일) */
  replyDays: 3,
  /** 가게가 기한 안에 답하지 않으면 이 금액까지는 요청대로 자동 환불, 넘으면 맡김 조정 */
  autoMax: 100000,
  /** 가게 답(다시 작업·거절)에 손님이 이 날 수 동안 답하지 않으면 그 답대로 끝 */
  closeDays: 7,
  /** 가게 답(다시 작업·거절) 최소 글자 */
  answerMin: 5,
} as const;

/** 손님이 고르는 환불 이유 */
export const REFUND_REASONS = ['작업이 약속과 달라요', '작업이 덜 됐어요', '맡긴 것이 상했어요', '결제가 잘못됐어요', '기타'] as const;
/** 사장님이 한 번에 고르는 답 (손님에게 그대로 가요. 고쳐 쓸 수 있어요) */
export const REFUND_ANSWERS = {
  redo: '불편 드려 죄송해요. 편한 때 오시면 무료로 다시 해 드릴게요.',
  decline: '맡기실 때 이미 있던 부분이에요. 맡긴 일 화면의 맡을 때 사진을 확인해 주세요.',
  refund: '불편 드려 죄송해요. 요청하신 금액을 환불해 드려요.',
} as const;

/** 가게가 답하지 않으면 어떻게 되는지 */
export const ifNoReply = (asked: number) => (asked <= REFUND_RULES.autoMax ? '요청대로 환불돼요' : '맡김이 사진과 기록을 보고 정해요');

/** 사장님이 먼저 환불할 때 이유 */
export const OWNER_REFUND_REASONS = ['금액을 잘못 받았어요', '작업을 다 못 했어요', '손님과 합의했어요', '기타'] as const;

const OPEN: RefundStatus[] = ['requested', 'redo', 'declined', 'review', 'approved', 'refunding', 'failed'];
export const isOpenRefund = (r: Refund) => OPEN.includes(r.status);
/** 진행 중인 환불 (한 일에 하나) */
export const openRefund = (j: Job) => (j.refunds ?? []).find(isOpenRefund);
/** 아직 돌려줄 수 있는 금액 */
export const refundLeft = (p: Payment) => p.total - (p.refunded ?? 0);
/** 환불을 빼고 남은 결제 금액 */
export const netTotal = (p: Payment) => refundLeft(p);
/** 끝난 환불 합계 */
export const refundedOf = (j: Job) => (j.refunds ?? []).filter((r) => r.status === 'refunded').reduce((a, r) => a + (r.amount ?? 0), 0);

const DAY = 86400000;
const addMonths = (iso: string, n: number) => {
  const d = new Date(iso);
  d.setMonth(d.getMonth() + n);
  return d;
};

/** 손님이 지금 환불을 요청할 수 없는 까닭 (요청할 수 있으면 '') */
export function refundBlock(j: Job, now: Date = new Date()): string {
  const p = j.payment;
  if (!p) return '결제한 일만 환불을 요청할 수 있어요.';
  if (refundLeft(p) <= 0) return '이미 모두 환불된 일이에요.';
  if (openRefund(j)) return '이미 진행 중인 환불 요청이 있어요.';
  if (addMonths(p.paidAt, REFUND_RULES.askMonths) < now) return `결제한 지 ${REFUND_RULES.askMonths}개월이 지나 앱에서는 요청할 수 없어요. 맡김 고객센터로 연락해 주세요.`;
  return '';
}

/** 가게가 답해야 하는 때 */
export const replyDue = (r: Refund) => new Date(new Date(r.requestedAt).getTime() + REFUND_RULES.replyDays * DAY).toISOString();

/** 이번 환불을 카드 등(cash)과 포인트로 나누기: 낸 돈부터 */
export function splitRefund(p: Payment, amount: number) {
  const cashLeft = paidOf(p) - (p.cashRefunded ?? 0);
  const cash = Math.max(0, Math.min(amount, cashLeft));
  return { cash, points: amount - cash };
}

/** 환불이 끝났을 때 결제·환불 값 (서버 finish_refund 와 같은 계산). 시연판에서 쓴다. */
export function settleRefund(j: Job, r: Refund, at: string, nextPayday: (d: Date) => Date): { payment: Payment; refund: Refund } {
  const p = j.payment;
  if (!p || !r.amount) throw new Error('환불할 결제가 없어요.');
  const done = (j.refunds ?? []).filter((x) => x.status === 'refunded');
  const feeNow = p.fee - done.reduce((a, x) => a + (x.feeBack ?? 0), 0);
  const leftNew = refundLeft(p) - r.amount;
  if (leftNew < 0) throw new Error('결제 금액보다 많이 환불할 수 없어요.');
  const feeBack = feeNow - Math.round(leftNew * p.rate);
  const { cash, points } = splitRefund(p, r.amount);
  // 아직 입금 전이면 그 결제와 같은 입금일에서, 이미 입금됐으면 다음 입금일에서 뺀다
  const paidOut = new Date(p.payoutOn).getTime() < new Date(at).getTime();
  return {
    payment: { ...p, refunded: (p.refunded ?? 0) + r.amount, cashRefunded: (p.cashRefunded ?? 0) + cash },
    refund: {
      ...r,
      status: 'refunded',
      refundedAt: at,
      cash,
      points,
      feeBack,
      payoutBack: r.amount - feeBack,
      payoutOn: paidOut ? nextPayday(new Date(at)).toISOString() : p.payoutOn,
    },
  };
}

/** 정산 한 줄: 결제(+) 또는 환불(−) */
export type PayoutItem = { job: Job; kind: 'pay' | 'refund'; amount: number; payoutOn: string; at: string; refund?: Refund };

/** 맡은 일들 → 정산 줄 (입금일 순이 아님) */
export function payoutItems(jobs: Job[]): PayoutItem[] {
  const out: PayoutItem[] = [];
  for (const j of jobs) {
    if (!j.payment) continue;
    out.push({ job: j, kind: 'pay', amount: j.payment.payout, payoutOn: j.payment.payoutOn, at: j.payment.paidAt });
    for (const r of j.refunds ?? []) {
      if (r.status !== 'refunded' || !r.payoutBack || !r.payoutOn) continue;
      out.push({ job: j, kind: 'refund', amount: -r.payoutBack, payoutOn: r.payoutOn, at: r.refundedAt ?? r.requestedAt, refund: r });
    }
  }
  return out;
}

/** 다음 입금일과 그날 금액 (환불을 빼고) */
export function nextPayout(jobs: Job[], now: Date = new Date()) {
  const day0 = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
  const day = (iso: string) => {
    const d = new Date(iso);
    return new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
  };
  const up = payoutItems(jobs).filter((x) => day(x.payoutOn) >= day0);
  const date = up.map((x) => x.payoutOn).sort()[0];
  const items = date ? up.filter((x) => day(x.payoutOn) === day(date)) : [];
  return { date, sum: items.reduce((a, x) => a + x.amount, 0), refunds: items.filter((x) => x.kind === 'refund').reduce((a, x) => a - x.amount, 0) };
}

/** 화면에 보일 상태 이름과 설명 */
export function refundLabel(r: Refund, side: 'customer' | 'owner'): { title: string; body: string; tone: 'acc' | 'mut' | 'ok' | 'warn' } {
  const amt = (n?: number) => won(n ?? 0);
  switch (r.status) {
    case 'requested':
      return side === 'customer'
        ? { title: '가게 답을 기다려요', body: `${REFUND_RULES.replyDays}일 안에 가게 답이 없으면 ${ifNoReply(r.asked)}.`, tone: 'acc' }
        : { title: '손님이 환불을 요청했어요', body: `${REFUND_RULES.replyDays}일 안에 답해 주세요. 답이 없으면 ${ifNoReply(r.asked)}.`, tone: 'warn' };
    case 'redo':
      return side === 'customer'
        ? { title: '가게가 다시 작업을 제안했어요', body: `동의하지 않으면 맡김에 조정을 요청할 수 있어요. ${REFUND_RULES.closeDays}일 동안 답이 없으면 가게 제안대로 끝나요.`, tone: 'acc' }
        : { title: '다시 작업을 제안했어요', body: '손님 답을 기다려요.', tone: 'mut' };
    case 'declined':
      return side === 'customer'
        ? { title: '가게가 환불을 거절했어요', body: `동의하지 않으면 맡김에 조정을 요청할 수 있어요. ${REFUND_RULES.closeDays}일 동안 답이 없으면 그대로 끝나요.`, tone: 'acc' }
        : { title: '환불을 거절했어요', body: '손님 답을 기다려요. 손님이 조정을 요청하면 맡김이 사진과 기록을 살펴봐요.', tone: 'mut' };
    case 'review':
      return { title: '맡김이 살펴보고 있어요', body: '맡기기 전·후 사진, 추가 작업 동의, 결제 기록을 보고 연락드릴게요.', tone: 'acc' };
    case 'approved':
    case 'refunding':
      return { title: `환불 ${amt(r.amount)} 처리 중`, body: '결제 취소가 끝나면 알려 드릴게요.', tone: 'acc' };
    case 'failed':
      return { title: '결제 취소가 늦어지고 있어요', body: '맡김이 확인하고 있어요. 곧 다시 처리할게요.', tone: 'warn' };
    case 'refunded':
      return side === 'customer'
        ? {
            title: `환불 ${amt(r.amount)} 완료`,
            body: [
              r.cash ? `결제 취소 ${amt(r.cash)}은 결제 수단에 따라 3~7영업일 안에 돌아가요.` : '',
              r.points ? `포인트 ${commas(r.points)}P는 바로 쓸 수 있어요.` : '',
            ].filter(Boolean).join(' '),
            tone: 'ok',
          }
        : { title: `환불 ${amt(r.amount)} 완료`, body: `정산에서 ${amt(r.payoutBack)}을 빼요 (수수료 ${amt(r.feeBack)} 돌려드림).`, tone: 'ok' };
    case 'closed':
      return { title: '환불 요청이 끝났어요', body: r.answer ?? '', tone: 'mut' };
  }
}
