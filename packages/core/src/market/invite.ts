/**
 * 친구 초대.
 *
 * - 손님마다 초대 코드(6자리)가 있다. 친구가 가입하고 코드를 넣는다.
 * - 친구가 첫 결제(1만 원 이상)를 하면 친구와 초대한 사람 모두 1,000P.
 *   포인트는 후기 포인트처럼 결제 7일 뒤에 들어오고 1년 동안 쓸 수 있다.
 * - 코드는 가입 30일 안, 첫 결제 전에만 넣을 수 있다. 내 코드는 못 넣는다.
 * - 초대해서 받는 포인트는 한 달에 10명까지 (친구는 그래도 받는다).
 *
 * 실제 지급은 서버가 결제가 들어올 때 한다 (supabase/migrations/20261224000000_points_invites.sql).
 */
export const INVITE_RULES = {
  /** 초대한 사람이 받는 포인트 */
  reward: 1000,
  /** 초대받은 친구가 받는 포인트 */
  friendReward: 1000,
  /** 첫 결제가 이 금액 이상이어야 */
  minPay: 10000,
  /** 초대한 사람이 한 달에 포인트를 받는 친구 수 */
  monthlyMax: 10,
  /** 가입하고 이 기간 안에만 코드를 넣을 수 있음 */
  enterDays: 30,
} as const;

/** 헷갈리는 글자(0·O·1·I·L) 뺀 문자 */
const ABC = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';

/** 번호로 만든 내 초대 코드 (시연용. 실제는 서버가 무작위로 만들어 저장) */
export function inviteCodeOf(phone: string) {
  let h = 2166136261;
  for (const ch of phone.replace(/\D/g, '')) h = Math.imul(h ^ ch.charCodeAt(0), 16777619) >>> 0;
  let out = '';
  for (let i = 0; i < 6; i++) {
    out += ABC[h % ABC.length];
    h = Math.imul(h ^ (i + 7), 2654435761) >>> 0;
  }
  return out;
}

/** 넣은 코드 다듬기: 공백 빼고 대문자 */
export const cleanCode = (s: string) => s.replace(/\s/g, '').toUpperCase();
export const isCodeShape = (s: string) => new RegExp(`^[${ABC}]{6}$`).test(s);

/** 내가 초대한 친구 한 명 */
export type Invite = {
  /** 가린 번호 (010-****-1234) */
  phone: string;
  joinedAt: string;
  /** 첫 결제한 때 (1만 원 이상) */
  paidAt?: string;
  /** 이번 달 한도를 넘어 나는 포인트를 못 받음 */
  capped?: boolean;
};

/** 이번 달에 포인트를 받은 초대 수 */
export const rewardedThisMonth = (list: Invite[], now = new Date()) =>
  list.filter((x) => {
    if (!x.paidAt || x.capped) return false;
    const d = new Date(x.paidAt);
    return d.getFullYear() === now.getFullYear() && d.getMonth() === now.getMonth();
  }).length;

/** 초대 메시지 */
export const inviteMessage = (code: string) =>
  `맡김 써 봐! 세탁·수선·세차처럼 맡기고 기다리는 일을 사진과 알림으로 챙겨 줘.\n가입할 때 초대 코드 ${code} 넣고 첫 결제(1만 원 이상)하면 너도 나도 ${INVITE_RULES.friendReward.toLocaleString('ko-KR')}P 받아.`;
