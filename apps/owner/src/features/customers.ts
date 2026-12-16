import { fromYmd, isActive, ymd, type Booking, type Job, type Notes, type Review } from '@matgim/core';

export type Customer = {
  phone: string;
  /** 가장 최근에 맡긴 것 (차량·반려동물·옷 …) */
  item: string;
  /** 맡긴 일 수 (예약 없이 온 것 포함) */
  visits: number;
  /** 맡김으로 결제한 금액 합계 */
  spent: number;
  /** 마지막으로 온 날 (ISO) */
  last: string;
  next?: Booking;
  noshows: number;
  cancels: number;
  reviews: Review[];
  memo: string;
};

/** 번호별로 손님을 모은다: 맡긴 일·예약·후기·메모 */
export function customersOf(bookings: Booking[], jobs: Job[], reviews: Review[], notes: Notes): Customer[] {
  const map = new Map<string, Customer>();
  const get = (phone: string) => {
    let c = map.get(phone);
    if (!c) {
      c = { phone, item: '', visits: 0, spent: 0, last: '', noshows: 0, cancels: 0, reviews: [], memo: notes[phone] ?? '' };
      map.set(phone, c);
    }
    return c;
  };
  const byNew = [...jobs].sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  for (const j of byNew) {
    const c = get(j.customerPhone);
    c.visits += 1;
    c.spent += j.payment?.total ?? 0;
    if (!c.item) c.item = j.item;
    if (j.createdAt > c.last) c.last = j.createdAt;
  }
  const today = ymd(new Date());
  for (const b of [...bookings].sort((a, b) => (a.date + a.time).localeCompare(b.date + b.time))) {
    const c = get(b.customerPhone);
    if (b.status === 'noshow') c.noshows += 1;
    if (b.status === 'cancelled' && b.cancelledBy === 'customer') c.cancels += 1;
    if (isActive(b) && b.date >= today && !c.next) c.next = b;
    if (!c.item) c.item = b.item;
    if (b.status === 'noshow' && !c.last) c.last = fromYmd(b.date).toISOString();
  }
  for (const r of reviews) get(r.customerPhone).reviews.push(r);
  // 거절만 받은 손님(온 적도, 올 예정도 없음)은 장부에 넣지 않는다.
  return [...map.values()].filter((c) => c.visits || c.next || c.noshows || c.cancels);
}

export const custTags = (c: Customer) => {
  const t: { text: string; tone: 'acc' | 'warn' | 'ok' | 'mut' }[] = [];
  if (c.visits >= 3) t.push({ text: '단골', tone: 'acc' });
  else if (c.visits === 0) t.push({ text: '아직 안 옴', tone: 'mut' });
  else if (c.visits === 1) t.push({ text: '처음 손님', tone: 'mut' });
  if (c.noshows) t.push({ text: `노쇼 ${c.noshows}`, tone: 'warn' });
  if (c.next) t.push({ text: '예약 있음', tone: 'ok' });
  return t;
};
