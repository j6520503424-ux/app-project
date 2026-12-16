import type { ShopProfile } from './profile';

/**
 * 예약. 손님이 손님 앱(또는 가게 링크)에서 가격표의 작업과 시간을 골라 보낸다.
 * 사장님은 수락·거절·다른 시간 제안만 하고, 손님이 오면 '도착 · 접수' 한 번으로 맡은 일이 된다.
 *
 * requested: 손님이 보냄, 사장님 답 기다림
 * proposed : 사장님이 다른 시간을 제안, 손님 답 기다림
 * confirmed: 확정
 * done     : 손님이 와서 맡은 일로 넘어감 (jobId)
 * declined / cancelled / noshow: 끝
 */
export type BookingStatus = 'requested' | 'proposed' | 'confirmed' | 'done' | 'declined' | 'cancelled' | 'noshow';

export type Booking = {
  id: string;
  shopId: string;
  customerPhone: string;
  menuId?: string;
  service: string;
  price: number;
  /** 가격표가 "부터"면 true: 보고 나서 금액이 정해짐 */
  from: boolean;
  minutes: number;
  /** 업종별 맡길 것 (차량·반려동물·옷 …) */
  item: string;
  /** 손님 요청사항 */
  request: string;
  date: string; // YYYY-MM-DD
  time: string; // HH:MM
  status: BookingStatus;
  proposed?: { date: string; time: string };
  /** 거절·취소 이유 */
  reason?: string;
  cancelledBy?: 'customer' | 'owner';
  jobId?: string;
  createdAt: string;
  updatedAt: string;
};

/** 예약 받는 방법. 가게 꾸미기 > 예약 설정에서 바꾼다. */
export type BookingRules = {
  /** 빈 시간이면 사장님 확인 없이 바로 확정 */
  auto: boolean;
  /** 예약 시간 간격(분) */
  slot: number;
  /** 같은 시간에 받을 수 있는 손님 수 (작업대·자리 수) */
  capacity: number;
  /** 며칠 뒤까지 받을지 */
  days: number;
};

export const DEFAULT_RULES: BookingRules = { auto: false, slot: 30, capacity: 1, days: 14 };

export const BOOKING_LABEL: Record<BookingStatus, { text: string; tone: 'acc' | 'warn' | 'ok' | 'mut' | 'dark' }> = {
  requested: { text: '새 예약 요청', tone: 'warn' },
  proposed: { text: '시간 변경 제안함', tone: 'mut' },
  confirmed: { text: '확정', tone: 'ok' },
  done: { text: '도착 · 접수됨', tone: 'acc' },
  declined: { text: '거절함', tone: 'mut' },
  cancelled: { text: '취소됨', tone: 'mut' },
  noshow: { text: '노쇼', tone: 'mut' },
};

export const DECLINE_REASONS = ['그 시간은 예약이 꽉 찼어요', '그날은 쉬어요', '지금은 그 작업을 안 해요', '재료·부품이 없어요'];
export const CANCEL_REASONS = ['가게 사정으로 그 시간에 못 해요', '손님이 전화로 취소했어요', '갑자기 쉬게 됐어요'];

/** 아직 자리를 차지하는 예약 */
export const isActive = (b: Booking) => b.status === 'requested' || b.status === 'proposed' || b.status === 'confirmed';

const pad = (n: number) => String(n).padStart(2, '0');
export const ymd = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
export const fromYmd = (s: string) => {
  const [y, m, d] = s.split('-').map(Number);
  return new Date(y, m - 1, d);
};
export const addDaysYmd = (s: string, n: number) => {
  const d = fromYmd(s);
  d.setDate(d.getDate() + n);
  return ymd(d);
};
const WD = ['일', '월', '화', '수', '목', '금', '토'];
/** "오늘 · 12월 16일 (수)" */
export function dateLabel(s: string, short = false): string {
  const d = fromYmd(s);
  const today = ymd(new Date());
  const rel = s === today ? '오늘' : s === addDaysYmd(today, 1) ? '내일' : s === addDaysYmd(today, 2) ? '모레' : '';
  const base = short ? `${d.getMonth() + 1}/${d.getDate()} (${WD[d.getDay()]})` : `${d.getMonth() + 1}월 ${d.getDate()}일 (${WD[d.getDay()]})`;
  return rel ? `${rel} · ${base}` : base;
}
export const weekday = (s: string) => WD[fromYmd(s).getDay()];

const toMin = (hm: string) => Number(hm.slice(0, 2)) * 60 + Number(hm.slice(3, 5));
const toHm = (m: number) => `${pad(Math.floor(m / 60))}:${pad(m % 60)}`;

/**
 * 그날 예약 가능한 시간. 영업시간 안에서 slot 간격으로, 같은 시간 예약이 capacity보다 적은 곳.
 * 오늘이면 지금부터 30분 뒤 시간만.
 */
export function slotsFor(profile: Pick<ShopProfile, 'hours' | 'booking'>, date: string, bookings: Booking[], exceptId?: string): { time: string; left: number }[] {
  const rules = profile.booking;
  const h = profile.hours[(fromYmd(date).getDay() + 6) % 7];
  if (!h || h.closed) return [];
  const taken = new Map<string, number>();
  for (const b of bookings) {
    if (b.id === exceptId) continue;
    if (isActive(b) && b.date === date) taken.set(b.time, (taken.get(b.time) ?? 0) + 1);
    if (b.status === 'proposed' && b.proposed?.date === date) taken.set(b.proposed.time, (taken.get(b.proposed.time) ?? 0) + 1);
  }
  const now = new Date();
  const earliest = date === ymd(now) ? now.getHours() * 60 + now.getMinutes() + 30 : 0;
  const out: { time: string; left: number }[] = [];
  for (let m = toMin(h.open); m + rules.slot <= toMin(h.close); m += rules.slot) {
    if (m < earliest) continue;
    const t = toHm(m);
    out.push({ time: t, left: rules.capacity - (taken.get(t) ?? 0) });
  }
  return out;
}

export const byTime = (a: Booking, b: Booking) => (a.date + a.time).localeCompare(b.date + b.time);
