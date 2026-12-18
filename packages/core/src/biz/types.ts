import type { IndustryId } from './industries';
import type { ShopProfile } from './profile';

/** bankbookUri: 통장 사본 사진. 정산 계좌가 사장님 명의인지 확인하는 데 쓴다. */
/** verifiedAt: 맡김이 통장 사본과 예금주를 확인한 때 (실제 서버만). 없으면 '확인 중' */
export type BankAccount = { bank: string; account: string; holder: string; bankbookUri?: string; verifiedAt?: string };

export type Shop = {
  id: string;
  ownerId: string;
  industry: IndustryId;
  name: string;
  phone: string;
  address: string;
  addressDetail: string;
  bizNo: string;
  ownerName: string;
  bankAccount: BankAccount;
  /** 손님에게 보이는 가게 꾸미기. 없으면 emptyProfile() */
  profile?: ShopProfile;
  /** 시연 데이터 판 (시연 가게에만) */
  seed?: number;
  createdAt: string;
  /** 가게 위치 (서버가 주소로 찾아 넣는다. 없으면 '가까운 순'에서 뒤로) */
  lat?: number;
  lng?: number;
};

export type ShopInput = Omit<Shop, 'id' | 'ownerId' | 'createdAt' | 'profile' | 'seed' | 'lat' | 'lng'>;

/** 주소 검색 결과 하나 (도로명 · 지번 · 건물 이름 · 우편번호) */
export type AddressHit = { road: string; jibun: string; building: string; zip: string; lat: number; lng: number };

/** before: 맡을 때 상태 · after: 완료 사진 · extra: 추가 작업 근거 */
export type PhotoKind = 'before' | 'after' | 'extra';
export type Photo = { id: string; uri: string; kind: PhotoKind; at: string };

/** withdrawn: 손님이 답하기 전에 사장님이 거둠 */
export type ExtraStatus = 'pending' | 'approved' | 'declined' | 'withdrawn';
export type Extra = {
  id: string;
  title: string;
  amount: number;
  reason: string;
  /** 손님이 거절할 때 대신 할 일 */
  alt: string;
  photoUri?: string;
  status: ExtraStatus;
  requestedAt: string;
  decidedAt?: string;
};

export type JobEvent = { at: string; text: string };

/**
 * usedPoints: 손님이 쓴 맡김 포인트 (맡김이 부담, 가게 입금액은 그대로) · method: 결제 수단 이름
 * fee·payout 은 결제할 때 값 그대로. 환불하면 refunded(합계 기준)가 늘고, 정산에서 빼는 금액은 Refund 에 따로 있다.
 */
export type Payment = {
  total: number;
  rate: number;
  fee: number;
  payout: number;
  paidAt: string;
  payoutOn: string;
  usedPoints?: number;
  method?: string;
  /** 지금까지 환불한 금액 (합계 기준) · 그중 카드 등으로 돌려준 돈 */
  refunded?: number;
  cashRefunded?: number;
};

/**
 * 환불. requested 손님 요청 → (가게) approved 환불 · redo 다시 작업 · declined 거절
 * → (손님) closed 받아들임 · review 맡김 조정 → approved → refunding → refunded (실패하면 failed)
 */
export type RefundStatus = 'requested' | 'redo' | 'declined' | 'review' | 'approved' | 'refunding' | 'refunded' | 'failed' | 'closed';
export type Refund = {
  id: string;
  openedBy: 'customer' | 'owner' | 'admin';
  reason: string;
  detail: string;
  /** 손님이 찍은 사진 */
  photoUri?: string;
  /** 손님이 원한 금액 · 정해진 금액 (모두 합계 기준) */
  asked: number;
  amount?: number;
  /** 가게·맡김의 답 */
  answer?: string;
  status: RefundStatus;
  requestedAt: string;
  answeredAt?: string;
  refundedAt?: string;
  /** 결제 취소한 돈 · 돌려준 포인트 */
  cash?: number;
  points?: number;
  /** 가게: 돌려받은 수수료 · 정산에서 빼는 금액 · 빼는 정산일 */
  feeBack?: number;
  payoutBack?: number;
  payoutOn?: string;
};

/** 0 접수 · 1 맡을 때 기록 보냄 · 2 작업 중 · 3 완료 알림 보냄 · 4 결제·인도 끝 */
export type Stage = 0 | 1 | 2 | 3 | 4;

export type Job = {
  id: string;
  shopId: string;
  customerPhone: string;
  item: string;
  service: string;
  basePrice: number;
  /** 맡을 때 이미 있던 손상·특이사항 */
  note: string;
  stage: Stage;
  photos: Photo[];
  extras: Extra[];
  events: JobEvent[];
  payment?: Payment;
  /** 환불 (오래된 것부터) */
  refunds?: Refund[];
  /** 예약으로 들어온 일이면 그 예약 */
  bookingId?: string;
  /** 손님이 견적을 수락해서 생긴 일이면 그 견적 (금액은 견적 합계로 정해져 있다) */
  quoteId?: string;
  /** 손님이 가게 QR로 직접 접수한 일 (맡기 전에는 손님이 취소, 사장님이 지울 수 있다) */
  walkIn?: boolean;
  /** 가격표의 걸리는 시간(분). 현장 접수가 예약 칸을 얼마나 잡는지 */
  minutes?: number;
  /** 사장님이 손님에게 알려 준 완료 예정 시각 (없으면 가격표 시간으로 어림) */
  readyBy?: string;
  /** 손님이 맡김 밖(현금·가게 카드 단말기)에서 내고 사장님이 닫은 때. 수수료·단골·후기·포인트에 들어가지 않는다 */
  offlineAt?: string;
  /** 결제 요청을 다시 보낸 횟수 (3번까지) · 마지막 때 */
  payReminds?: number;
  payRemindedAt?: string;
  createdAt: string;
  updatedAt: string;
};

/** 결제 요청 다시 보내기: 완료 알림 1시간 뒤부터, 6시간에 한 번, 3번까지 (서버 remind_payment 와 같은 규칙) */
export const PAY_REMIND = { max: 3, everyHours: 6, afterDoneHours: 1 } as const;
/** 결제 요청을 지금 다시 보낼 수 없는 까닭 (보낼 수 있으면 '') */
export function remindBlock(j: Job, now: Date = new Date()): string {
  if (j.stage !== 3 || j.payment || j.offlineAt) return '결제를 기다리는 일만 다시 보낼 수 있어요.';
  if ((j.payReminds ?? 0) >= PAY_REMIND.max) return `결제 요청은 ${PAY_REMIND.max}번까지 다시 보낼 수 있어요. 손님에게 직접 연락해 주세요.`;
  const H = 3600000;
  if (j.payRemindedAt && now.getTime() - new Date(j.payRemindedAt).getTime() < PAY_REMIND.everyHours * H)
    return `결제 요청은 ${PAY_REMIND.everyHours}시간에 한 번 보낼 수 있어요.`;
  if (now.getTime() - new Date(j.updatedAt).getTime() < PAY_REMIND.afterDoneHours * H) return '완료 알림을 보낸 지 1시간이 지나면 다시 보낼 수 있어요.';
  return '';
}

/** 가게 QR 접수를 아직 맡기 전이라 지울 수 있는지 (사진·추가금·결제가 없을 때) */
export const canDropWalkIn = (j: Job) => !!j.walkIn && j.stage === 0 && !j.photos.length && !j.extras.length && !j.payment;

/** note 가 손님이 쓴 요청사항인지 (예약·가게 QR로 들어온 일). 아니면 사장님이 적은 '원래 있던 것' */
export const noteIsRequest = (j: Pick<Job, 'walkIn' | 'bookingId'>) => !!j.walkIn || !!j.bookingId;
export const noteLabel = (j: Pick<Job, 'walkIn' | 'bookingId'>) => (noteIsRequest(j) ? '손님 요청' : '원래 있던 것');

export type JobInput = Pick<Job, 'customerPhone' | 'item' | 'service' | 'basePrice' | 'note'>;

export const approvedExtras = (j: Job) => j.extras.filter((e) => e.status === 'approved').reduce((a, e) => a + e.amount, 0);
export const totalOf = (j: Job) => j.basePrice + approvedExtras(j);
/** 손님이 실제로 낸 돈 (합계 − 쓴 포인트) */
export const paidOf = (p: Payment) => p.total - (p.usedPoints ?? 0);
export const pendingExtra = (j: Job) => j.extras.find((e) => e.status === 'pending');
