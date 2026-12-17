import type { ShopProfile } from './profile';

/**
 * 예약. 손님이 손님 앱(또는 가게 링크)에서 가격표의 작업과 시간을 골라 보낸다.
 * 사장님은 수락·거절·다른 시간 제안(확정 뒤에도)을 하고, 손님이 오면 '도착 · 접수' 한 번으로 맡은 일이 된다.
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
  /** auto: 사장님이 답 기한 안에 답하지 않아 자동 취소 */
  cancelledBy?: 'customer' | 'owner' | 'auto';
  /** 확정된 예약의 시간을 바꾸자고 한 것. 손님이 거절하면 원래 시간 그대로 확정 */
  fromConfirmed?: boolean;
  jobId?: string;
  /** 이 작업이 쓰는 자리 (가게 '자리' 중 하나의 id). 없으면 첫 자리 */
  seat?: string;
  /** 맡겨 두는 일: 접수 한 칸만 자리를 잡고, 끝나는 건 readyDays 뒤 */
  drop?: boolean;
  readyDays?: number;
  /** 자리 시간은 안 잡고 '하루 최대' 건수에만 들어가는 기록 (이미 끝난 현장·직접 접수) */
  countOnly?: boolean;
  createdAt: string;
  updatedAt: string;
};

/**
 * 가게의 '자리': 리프트·세차 베이·미용사·청소팀처럼 같은 시간에 손님을 받는 단위.
 * count = 같은 시간에 몇 개, dayCap = 하루 최대 몇 건 (없으면 제한 없음).
 */
export type Seat = { id: string; name: string; count: number; dayCap?: number };
export const MAX_SEATS = 4;

/** 예약 받는 방법. 예약 탭 › 설정에서 바꾼다. */
export type BookingRules = {
  /** 맡김 예약은 모두 바로 확정이다 (늘 true). 옛 저장값 호환용으로만 남긴다. */
  auto: boolean;
  /** 예약 시간 간격(분) */
  slot: number;
  /** 같은 시간에 받을 수 있는 손님 수 (자리가 하나일 때의 옛 값. seats 가 있으면 seats 를 따른다) */
  capacity: number;
  /** 우리 가게 자리 (여러 종류). 비어 있으면 capacity 개짜리 자리 하나 */
  seats?: Seat[];
  /** 작업이 끝나고 다음 손님까지 비워 둘 시간(분) — 정리·청소·이동 */
  buffer?: number;
  /** 며칠 뒤까지 받을지 */
  days: number;
  /** 매일 쉬는 시간 (점심). 둘 다 ''면 없음 */
  breakFrom: string;
  breakTo: string;
  /** (옛 '수락 후 확정' 예약용) 새 요청에 답할 시간. 지나면 자동 취소 */
  replyHours: number;
  /** 손님에게 전날 저녁 · 1시간 전 알림 */
  remindDayBefore: boolean;
  remindHourBefore: boolean;
  /** 이 가게에서 노쇼 2번 이상인 손님은 앱으로 예약하지 못한다 (전화로만) */
  noshowGuard: boolean;
};

export const DEFAULT_RULES: BookingRules = {
  auto: true, slot: 30, capacity: 1, days: 14,
  breakFrom: '', breakTo: '', replyHours: 3, remindDayBefore: true, remindHourBefore: true, noshowGuard: true,
};

/** 가게 자리 목록 (옛 capacity 하나짜리도 자리 하나로) */
export const seatsOf = (r: Pick<BookingRules, 'seats' | 'capacity'>): Seat[] =>
  r.seats?.length ? r.seats : [{ id: 'main', name: '자리', count: Math.max(1, r.capacity || 1) }];
/** 작업이 쓰는 자리. 모르는 id 면 첫 자리 */
export const seatOf = (r: Pick<BookingRules, 'seats' | 'capacity'>, id?: string): Seat => {
  const all = seatsOf(r);
  return all.find((x) => x.id === id) ?? all[0];
};
export const totalSeats = (r: Pick<BookingRules, 'seats' | 'capacity'>) => seatsOf(r).reduce((n, x) => n + x.count, 0);
/** 가격표 작업의 자리·방식을 예약에 붙인다 */
export const seatFields = (m?: { seat?: string; drop?: boolean; readyDays?: number }) =>
  m ? { seat: m.seat, drop: !!m.drop, readyDays: m.drop ? m.readyDays : undefined } : {};
/** 예약·작업이 자리를 잡는 길이(분): 맡겨 두는 일은 접수 한 칸, 아니면 걸리는 시간 + 여유 */
export const holdLen = (b: { minutes: number; drop?: boolean }, slot: number, buffer = 0) =>
  b.drop ? slot : spanOf(b.minutes + Math.max(0, buffer), slot) * slot;
/** 손님에게 보여 줄 맡기는 시간: '10:00~11:20' 또는 '10:00 맡기기 · 보통 3일' */
export const whenText = (b: { time: string; minutes: number; drop?: boolean; readyDays?: number }) =>
  b.drop ? `${b.time} 맡기기${b.readyDays ? ` · 보통 ${b.readyDays}일 걸려요` : ''}` : timeRange(b.time, b.minutes);

/** 사장님이 막아 둔 시간. from·to가 ''면 하루 종일 */
export type Block = { id: string; date: string; from: string; to: string; reason: string };
export const BLOCK_REASONS = ['개인 사정', '장비 점검', '교육·행사', '단체 예약'];
export const NOSHOW_LIMIT = 2;

export const BOOKING_LABEL: Record<BookingStatus, { text: string; tone: 'acc' | 'warn' | 'ok' | 'mut' | 'dark' }> = {
  requested: { text: '새 예약 요청', tone: 'warn' },
  proposed: { text: '시간 바꾸자고 함', tone: 'mut' },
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

export const toMin = (hm: string) => Number(hm.slice(0, 2)) * 60 + Number(hm.slice(3, 5));
export const toHm = (m: number) => `${pad(Math.floor(m / 60))}:${pad(m % 60)}`;

type Prof = Pick<ShopProfile, 'hours' | 'booking' | 'blocks'>;

/** 그날 영업시간. 쉬는 요일이면 null */
export const hoursOn = (p: Pick<ShopProfile, 'hours'>, date: string) => {
  const h = p.hours[(fromYmd(date).getDay() + 6) % 7];
  return !h || h.closed ? null : { open: toMin(h.open), close: toMin(h.close) };
};

/** 작업이 차지하는 칸 수 (시간 간격 단위, 최소 1칸) */
export const spanOf = (minutes: number, slot: number) => Math.max(1, Math.ceil(Math.max(0, minutes) / slot));

/** 막힌 시간이면 그 막음 */
export const blockAt = (p: Pick<ShopProfile, 'blocks'>, date: string, m: number) =>
  p.blocks.find((b) => b.date === date && (!b.from || (toMin(b.from) <= m && m < toMin(b.to))));
export const dayBlocked = (p: Pick<ShopProfile, 'blocks'>, date: string) => p.blocks.find((b) => b.date === date && !b.from);
/** 이 시간(분) 이상 걸리는 작업은 쉬는 시간에 시작은 못 해도 쉬는 시간을 넘어 이어질 수 있다 (입주 청소처럼 하루 걸리는 일). */
export const LONG_JOB = 240;
/** 'YYYY-MM-DD' + 'HH:MM' 이 지금보다 앞이면 true */
export const isPast = (date: string, time: string, now = new Date()) => {
  const t = fromYmd(date);
  t.setHours(Number(time.slice(0, 2)), Number(time.slice(3, 5)), 0, 0);
  return t.getTime() < now.getTime();
};
export const inBreak = (r: BookingRules, m: number) => !!r.breakFrom && !!r.breakTo && toMin(r.breakFrom) <= m && m < toMin(r.breakTo);

/** 그날 자리를 차지하는 예약들. 바꾸자고 한 예약은 새 시간도, 확정에서 바꾸는 중이면 원래 시간도 잡아 둔다. */
export function holding(bookings: Booking[], date: string, slot: number, exceptId?: string, buffer = 0) {
  const out: { b: Booking; start: number; end: number; at: 'main' | 'proposed' }[] = [];
  for (const b of bookings) {
    if (b.id === exceptId || b.countOnly) continue;
    const len = holdLen(b, slot, buffer);
    const main = b.status === 'requested' || b.status === 'confirmed' || b.status === 'done' || (b.status === 'proposed' && b.fromConfirmed);
    if (main && b.date === date) out.push({ b, start: toMin(b.time), end: toMin(b.time) + len, at: 'main' });
    // 지난 제안은 더 이상 자리를 잡지 않는다 (손님도 지난 시간은 수락할 수 없다)
    if (b.status === 'proposed' && b.proposed?.date === date && !isPast(b.proposed.date, b.proposed.time)) out.push({ b, start: toMin(b.proposed.time), end: toMin(b.proposed.time) + len, at: 'proposed' });
  }
  return out;
}

export type SlotWhy = 'past' | 'break' | 'block' | 'full' | 'close';
export type Slot = { time: string; left: number; why?: SlotWhy };

/** 그날 건수 (하루 최대 확인용, 이미 한 자리로 거른 목록). 바꾸자고 한 새 날짜도 센다. */
export function dayCount(bookings: Booking[], date: string, exceptId?: string) {
  return bookings.filter((b) => {
    if (b.id === exceptId) return false;
    const main = b.status === 'requested' || b.status === 'confirmed' || b.status === 'done' || (b.status === 'proposed' && b.fromConfirmed);
    return (main && b.date === date) || (b.status === 'proposed' && b.proposed?.date === date && b.date !== date);
  }).length;
}

/**
 * 그날 시작할 수 있는 시간. 서버 booking_fits 와 같은 식:
 * - 고른 작업이 걸리는 시간만큼 이어진 칸이 모두 영업시간 안이고, 쉬는 시간(긴 작업은 시작 칸만)·막은 시간이 아니어야 한다.
 * - 같은 자리(seat)를 쓰는 예약·진행 중 작업이 그 자리 개수보다 적어야 한다. 작업 뒤 여유(buffer)까지 자리를 잡는다.
 * - 맡겨 두는 일(drop)은 접수 한 칸만 잡는다.
 * - 그 자리에 하루 최대(dayCap)가 있으면 그날 건수가 넘지 않아야 한다.
 * 오늘이면 지금부터 30분 뒤 시간만.
 */
export function slotsFor(
  profile: Prof,
  date: string,
  bookings: Booking[],
  opts: { exceptId?: string; minutes?: number; seat?: string; drop?: boolean } = {},
): Slot[] {
  const r = profile.booking;
  const h = hoursOn(profile, date);
  if (!h) return [];
  const seat = seatOf(r, opts.seat);
  const first = seatsOf(r)[0].id;
  const buffer = Math.max(0, r.buffer ?? 0);
  const need = opts.drop ? 1 : spanOf(opts.minutes ?? r.slot, r.slot);
  const needHold = opts.drop ? 1 : spanOf((opts.minutes ?? r.slot) + buffer, r.slot);
  const mine = bookings.filter((b) => (b.seat && seatsOf(r).some((x) => x.id === b.seat) ? b.seat : first) === seat.id);
  const held = holding(mine, date, r.slot, opts.exceptId, buffer);
  const used = (m: number) => held.filter((x) => x.start <= m && m < x.end).length;
  const full = !!seat.dayCap && dayCount(mine, date, opts.exceptId) >= seat.dayCap;
  const now = new Date();
  const earliest = date === ymd(now) ? now.getHours() * 60 + now.getMinutes() + 30 : date < ymd(now) ? 24 * 60 : 0;
  const out: Slot[] = [];
  for (let m = h.open; m + r.slot <= h.close; m += r.slot) {
    let why: SlotWhy | undefined = m < earliest ? 'past' : full ? 'full' : undefined;
    let left = seat.count;
    for (let k = 0; k < Math.max(need, needHold) && !why; k++) {
      const mm = m + k * r.slot;
      if (k < need) {
        if (mm + r.slot > h.close) why = 'close';
        else if (inBreak(r, mm) && (k === 0 || need * r.slot < LONG_JOB)) why = 'break';
        else if (blockAt(profile, date, mm)) why = 'block';
      } else if (mm >= h.close) break;
      if (!why) {
        left = Math.min(left, seat.count - used(mm));
        if (left <= 0) why = 'full';
      }
    }
    out.push({ time: toHm(m), left: why ? 0 : left, why });
  }
  return out;
}

/** 하루 시간표: 칸마다 상태, 예약마다 자리(lane) */
export type GridRow = { m: number; time: string; kind: 'open' | 'break' | 'block' | 'past'; block?: Block; used: number };
export type GridItem = { b: Booking; start: number; end: number; lane: number; at: 'main' | 'proposed' };
export function dayGrid(profile: Prof, date: string, bookings: Booking[]) {
  const r = profile.booking;
  const h = hoursOn(profile, date);
  const shown = [...holding(bookings, date, r.slot), ...bookings.filter((b) => b.status === 'noshow' && b.date === date).map((b) => ({ b, start: toMin(b.time), end: toMin(b.time) + holdLen(b, r.slot), at: 'main' as const }))];
  if (!h && !shown.length) return null;
  const open = Math.min(h?.open ?? 24 * 60, ...shown.map((x) => x.start));
  const close = Math.max(h?.close ?? 0, ...shown.map((x) => x.end));
  const now = new Date();
  const nowM = date === ymd(now) ? now.getHours() * 60 + now.getMinutes() : date < ymd(now) ? 24 * 60 : -1;
  const live = shown.filter((x) => x.b.status !== 'noshow');
  const rows: GridRow[] = [];
  for (let m = open - (open % r.slot); m < close; m += r.slot) {
    const block = blockAt(profile, date, m);
    const kind = block ? 'block' : inBreak(r, m) ? 'break' : m + r.slot <= nowM ? 'past' : 'open';
    rows.push({ m, time: toHm(m), kind, block, used: live.filter((x) => x.start <= m && m < x.end).length });
  }
  // 겹치는 예약은 옆 칸으로
  const items: GridItem[] = [];
  const laneEnd: number[] = [];
  for (const x of [...shown].sort((a, b) => a.start - b.start || a.b.id.localeCompare(b.b.id))) {
    let lane = laneEnd.findIndex((e) => e <= x.start);
    if (lane < 0) lane = laneEnd.length;
    laneEnd[lane] = x.end;
    items.push({ ...x, lane });
  }
  return { rows, items, lanes: Math.max(totalSeats(r), laneEnd.length), start: rows[0]?.m ?? open, nowM, slot: r.slot };
}

/** 예약 시간 "10:00~11:20" */
export const timeRange = (time: string, minutes: number) => `${time}~${toHm(toMin(time) + Math.max(minutes, 0))}`;

/** 새 요청 답 기한까지 남은 분. 기한이 없으면 null */
export function replyLeft(b: Booking, r: BookingRules, now = Date.now()): number | null {
  if (b.status !== 'requested' || !r.replyHours) return null;
  return Math.floor((new Date(b.createdAt).getTime() + r.replyHours * 3600000 - now) / 60000);
}
export const leftText = (min: number) => (min <= 0 ? '곧 자동 취소돼요' : min < 60 ? `${min}분 안에 답해 주세요` : `${Math.floor(min / 60)}시간 ${min % 60 ? `${min % 60}분 ` : ''}안에 답해 주세요`);

/** 손님 한 명의 이 가게 기록 */
export type CustomerHistory = {
  visits: number;
  noshows: number;
  cancels: number;
  lines: { at: string; text: string; tone: 'ok' | 'warn' | 'mut' }[];
};
export function customerHistory(
  phone: string,
  bookings: Booking[],
  jobs: { customerPhone: string; createdAt: string; service: string; stage: number; basePrice: number }[],
  exceptId?: string,
): CustomerHistory {
  const js = jobs.filter((j) => j.customerPhone === phone);
  const bs = bookings.filter((b) => b.customerPhone === phone && b.id !== exceptId);
  const md = (iso: string) => {
    const d = new Date(iso);
    return `${d.getMonth() + 1}/${d.getDate()}`;
  };
  const lines = [
    ...js.map((j) => ({ at: j.createdAt, text: `${md(j.createdAt)} ${j.service} · ${j.stage >= 4 ? '완료' : '진행 중'}`, tone: 'ok' as const })),
    ...bs
      .filter((b) => b.status === 'noshow' || (b.status === 'cancelled' && b.cancelledBy === 'customer'))
      .map((b) => {
        const at = fromYmd(b.date).toISOString();
        return { at, text: `${md(at)} ${b.service} · ${b.status === 'noshow' ? '노쇼' : '손님 취소'}`, tone: b.status === 'noshow' ? ('warn' as const) : ('mut' as const) };
      }),
    ...bs.filter((b) => isActive(b)).map((b) => ({ at: fromYmd(b.date).toISOString(), text: `${dateLabel(b.date, true)} ${b.time} ${b.service} · 예약`, tone: 'mut' as const })),
  ].sort((a, b) => b.at.localeCompare(a.at));
  return {
    visits: js.length,
    noshows: bs.filter((b) => b.status === 'noshow').length,
    cancels: bs.filter((b) => b.status === 'cancelled' && b.cancelledBy === 'customer').length,
    lines,
  };
}

export const byTime = (a: Booking, b: Booking) => (a.date + a.time).localeCompare(b.date + b.time);

/** 예약 없이 들어온 일(현장 접수·사장님 직접 접수)이 잡은 자리를 예약처럼 나타낼 때 id 앞에 붙는다 (예약 화면이 아니라 맡은 일로 간다) */
export const WALKIN_HOLD = 'walkin:';
type HoldJob = {
  id: string; shopId: string; walkIn?: boolean; bookingId?: string; quoteId?: string; stage: number; minutes?: number; offlineAt?: string;
  item: string; service: string; basePrice: number; createdAt: string;
};
type HoldMenu = { name: string; minutes: number; seat?: string; drop?: boolean };
/**
 * 예약 없이 들어온 일(QR 현장 접수 + 사장님이 번호로 직접 접수한 일)이 그날 자리를 잡는다.
 * 접수 시각을 칸에 맞춰 내리고, 가격표(이름이 같은 작업)의 자리·걸리는 시간만큼 (최소 한 칸, 맡겨 두는 일은 한 칸).
 * 완료 알림을 보낸 일은 시간은 놓아 주고 '하루 최대' 건수에만 들어간다.
 * 예약으로 들어온 일은 예약(done)이 이미 자리를 잡고 있어서 뺀다. 견적으로 들어온 일도 뺀다. 서버 job_holds 와 같은 식.
 */
export function jobHolds(jobs: HoldJob[], slot: number, menu: HoldMenu[] = []): Booking[] {
  const out: Booking[] = [];
  for (const j of jobs) {
    // 견적으로 들어온 일(공사·이사)은 날짜가 길어 예약 칸을 잡지 않는다
    if (j.bookingId || j.quoteId) continue;
    const m = menu.find((x) => x.name === j.service);
    const t = new Date(j.createdAt);
    const raw = t.getHours() * 60 + t.getMinutes();
    const start = Math.floor(raw / slot) * slot;
    const mins = j.minutes || m?.minutes || 0;
    const end = Math.min(m?.drop ? start + slot : raw + Math.max(mins, slot), 24 * 60);
    out.push({
      id: WALKIN_HOLD + j.id, shopId: j.shopId, customerPhone: '', service: j.service, price: j.basePrice, from: false, minutes: end - start,
      item: j.item, request: '', date: ymd(t), time: toHm(start), status: 'done', jobId: j.id, createdAt: j.createdAt, updatedAt: j.createdAt,
      seat: m?.seat, drop: !!m?.drop, countOnly: j.stage >= 3 || !!j.offlineAt,
    });
  }
  return out;
}
