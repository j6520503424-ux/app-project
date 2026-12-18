import { maskKrPhone } from '../phone';
import { won } from './money';
import { readyText } from '../market/view';
import { payoutDate, TIERS } from './tier';
import { addDaysYmd, fromYmd, ymd, type Booking } from './booking';
import { DAYS, type ShopProfile } from './profile';
import type { Extra, Job, Photo, Shop, Stage } from './types';
import { SEED_VERSION, type Notes } from './store';
import type { Review } from './reviews';
import { QUOTE_INDUSTRIES, type Quote, type QuoteLine } from './quote';
import { DEMO_KITS, type DemoKit } from './demo-kits';
import { industryOf, seatDefault, type IndustryId } from './industries';

/**
 * 시연용 가게와 맡은 일. 가게 등록을 건너뛰고 바로 홈 화면을 볼 때 쓴다 (EXPO_PUBLIC_DEMO_SEED=1).
 * 진행 단계마다 한 건씩 + 이번 달 결제 끝난 일 여러 건.
 */

const at = (daysAgo: number, h: number, m = 0) => {
  const d = new Date();
  d.setDate(d.getDate() - daysAgo);
  d.setHours(h, m, 0, 0);
  return d;
};
const minsAgo = (n: number) => new Date(Date.now() - n * 60000);
const iso = (d: Date) => d.toISOString();

/** 사진 자리. 실제 앱에서는 사장님이 찍은 사진이 들어간다. */
function pic(label: string, hue: number, wide = false): string {
  const vb = wide ? 'viewBox="-150 0 600 300" width="600" height="300" preserveAspectRatio="xMidYMid slice"' : 'width="300" height="300"';
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" ${vb}><defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="hsl(${hue},35%,62%)"/><stop offset="1" stop-color="hsl(${hue + 30},30%,38%)"/></linearGradient></defs><rect x="-300" width="900" height="300" fill="url(#g)"/><g fill="none" stroke="rgba(255,255,255,.85)" stroke-width="8" stroke-linejoin="round"><path d="M48 186 L70 136 Q78 120 96 120 L204 120 Q222 120 230 136 L252 186 Z"/><rect x="40" y="186" width="220" height="40" rx="12"/></g><circle cx="88" cy="228" r="16" fill="rgba(255,255,255,.85)"/><circle cx="212" cy="228" r="16" fill="rgba(255,255,255,.85)"/><text x="150" y="276" text-anchor="middle" font-family="sans-serif" font-size="22" fill="#fff">${label}</text><text x="150" y="44" text-anchor="middle" font-family="sans-serif" font-size="16" fill="rgba(255,255,255,.8)">시연용 사진</text></svg>`;
  return 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg);
}

/** 시연 사진 주소. 없으면 그림으로 대신한다 (웹 시연판은 apps/owner/public/demo). */
export type DemoPhotos = {
  cover: string;
  logo?: string;
  gallery: { uri: string; caption: string }[];
  /** 맡을 때 사진 */
  front: string;
  scratch?: string;
  /** 끝난 뒤 사진 */
  after: string;
  /** 추가 작업 이유 사진 (세차장만. 다른 업종은 맡을 때 사진을 쓴다) */
  hood?: string;
  seat?: string;
};

let P: DemoPhotos | undefined;

type Spec = {
  phone: string;
  item: string;
  service: string;
  price: number;
  stage: Stage;
  start: Date;
  note?: string;
  extra?: Omit<Extra, 'id' | 'requestedAt' | 'decidedAt'>;
  /** 맡은 뒤 몇 분에 끝난다고 손님에게 알렸는지 */
  readyIn?: number;
};

const toMin = (t: string) => Number(t.slice(0, 2)) * 60 + Number(t.slice(3, 5));
const hhmm = (m: number) => `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;

/** 업종별 시연 가게 (기본 세차장). 진행 단계마다 한 건씩 + 이번 달 결제 끝난 일 여러 건. */
export function demoSeed(ownerId: string, photos?: DemoPhotos, industry: IndustryId = 'carwash'): { shop: Shop; jobs: Job[]; bookings: Booking[]; notes: Notes; reviews: Review[]; quotes: Quote[] } {
  P = photos;
  const kit = DEMO_KITS[industry] ?? DEMO_KITS.carwash;
  const ind = industryOf(industry);
  const shopId = 'demo-shop-' + ownerId;
  const shop: Shop = {
    id: shopId,
    ownerId,
    industry: ind.id,
    name: kit.name,
    phone: kit.phone,
    address: kit.address,
    addressDetail: kit.addressDetail,
    bizNo: '1248100998',
    ownerName: '김사장',
    bankAccount: { bank: '카카오뱅크', account: '3333012345678', holder: '김사장', bankbookUri: pic('통장 사본', 210) },
    profile: demoProfile(kit, industry),
    seed: SEED_VERSION,
    createdAt: iso(at(20, 10)),
  };
  const st = ind.stages;
  const tier = TIERS[0];
  // 값이 있는 메뉴만 맡은 일로 쓴다 (무료 상담·견적은 빼고)
  const paidMenu = kit.menu.filter((m) => m[1] > 0);
  const mn = (i: number) => paidMenu[Math.min(i, paidMenu.length - 1)];
  const it = kit.items;
  const x = kit.extras;
  const car = industry === 'carwash';
  const xp = (i: 0 | 1, label: string) => (car ? (i === 0 ? P?.hood : P?.seat) : i === 0 && kit.xphoto ? P?.front : undefined) ?? (i === 0 || car ? pic(label, i ? 40 : 20) : undefined);
  const extra = (i: 0 | 1 | 2, status: Extra['status'], withPhoto = false): Spec['extra'] => ({
    title: x[i][0], amount: x[i][1], reason: x[i][2], alt: status === 'approved' && !withPhoto ? '' : x[i][3], status,
    ...(withPhoto && i < 2 ? { photoUri: xp(i as 0 | 1, x[i][0]) } : {}),
  });
  const job = (phone: string, item: number, menu: number, stage: Stage, start: Date, more: Partial<Spec> = {}): Spec =>
    ({ phone, item: it[item], service: mn(menu)[0], price: mn(menu)[1], stage, start, ...more });

  const specs: Spec[] = [
    // 진행 중
    job('01023457788', 0, 0, 0, minsAgo(4)),
    job('01055550123', 1, 1, 1, minsAgo(25), { readyIn: 120, note: car ? '조수석 문 아래 긁힘 있음' : `${ind.checks[1]} 사진으로 남겨 둠` }),
    job('01098761234', 2, 2, 2, minsAgo(70), { extra: extra(0, 'pending', true) }),
    job('01033334444', 3, 1, 2, minsAgo(110), { extra: extra(1, 'approved', true), readyIn: 150 }),
    job('01066667777', 4, 0, 3, minsAgo(150)),
    // 결제 끝난 일 (이번 달)
    job('01055550123', 1, 0, 4, minsAgo(260)),
    job('01011112222', 5, 1, 4, at(1, 14)),
    job('01098761234', 2, 0, 4, at(3, 11), { extra: extra(2, 'approved') }),
    job('01044445555', 6, 0, 4, at(5, 16)),
    job('01033334444', 3, 0, 4, at(8, 10)),
    job('01077778888', 7, 2, 4, at(10, 13), { extra: extra(1, 'declined') }),
    job('01011112222', 5, 0, 4, at(12, 15)),
  ];

  const jobs = specs.map((sp, n): Job => {
    const id = `demo-job-${n + 1}`;
    const t = (mins: number) => iso(new Date(sp.start.getTime() + mins * 60000));
    const events: Job['events'] = [{ at: iso(sp.start), text: `접수 · ${maskKrPhone(sp.phone)} 손님` }];
    const photos: Photo[] = [];
    const extras: Extra[] = [];
    let total = sp.price;
    if (sp.stage >= 1) {
      photos.push({ id: id + '-b1', uri: P?.front ?? pic(`${st[1]} 사진`, 200 + n * 9), kind: 'before', at: t(2) });
      const side = P ? P.scratch : pic(`${st[1]} 사진 2`, 170 + n * 9);
      if (side) photos.push({ id: id + '-b2', uri: side, kind: 'before', at: t(3) });
      events.push({ at: t(4), text: `${st[1]} 기록을 손님에게 보냈어요 (사진 ${photos.length}장)` });
    }
    if (sp.stage >= 2) events.push({ at: t(6), text: `${st[2]} · 시작 알림을 보냈어요` });
    const readyBy = sp.readyIn && sp.stage < 3 ? iso(new Date(Math.ceil((sp.start.getTime() + sp.readyIn * 60000) / 600000) * 600000)) : undefined;
    if (readyBy) events.push({ at: t(7), text: `완료 예정 · ${readyText(readyBy, null)}` });
    if (sp.extra) {
      const e: Extra = { ...sp.extra, id: id + '-x', requestedAt: t(20), decidedAt: sp.extra.status === 'pending' ? undefined : t(26) };
      extras.push(e);
      events.push({ at: t(20), text: `추가 작업 동의 요청 · ${e.title} ${won(e.amount)}` });
      if (e.status === 'approved') {
        total += e.amount;
        events.push({ at: t(26), text: `손님이 동의했어요 (문자 인증) · ${e.title} ${won(e.amount)}` });
      } else if (e.status === 'declined') events.push({ at: t(26), text: `손님이 거절했어요 · ${e.title} → ${e.alt || '하지 않음'}` });
    }
    if (sp.stage >= 3) {
      photos.push({ id: id + '-a1', uri: P?.after ?? pic(st[3], 150 + n * 9), kind: 'after', at: t(55) });
      events.push({ at: t(56), text: `${st[3]} · 완료 알림과 결제 요청 ${won(total)}을 보냈어요` });
    }
    let payment: Job['payment'];
    if (sp.stage === 4) {
      const paidAt = new Date(sp.start.getTime() + 75 * 60000);
      const fee = Math.round(total * tier.rate);
      // 시연: 몇 건은 손님이 맡김 포인트를 섞어 냄 (포인트만큼은 맡김이 채워서 입금)
      const usedPoints = n % 3 === 1 ? Math.min(total, n % 2 ? 1500 : 500) : 0;
      payment = { total, rate: tier.rate, fee, payout: total - fee, paidAt: iso(paidAt), payoutOn: iso(payoutDate(paidAt)), usedPoints: usedPoints || undefined, method: '카드' };
      events.push({ at: iso(paidAt), text: `결제 완료 ${won(total)} · ${st[4]}` });
    }
    const last = events[events.length - 1].at;
    return { id, shopId, customerPhone: sp.phone, item: sp.item, service: sp.service, basePrice: sp.price, note: sp.note ?? '', stage: sp.stage, photos, extras, events, payment, readyBy, createdAt: iso(sp.start), updatedAt: last };
  });

  const bookings = demoBookings(shopId, jobs, kit, shop.profile!);
  const notes: Notes = {
    '01011112222': kit.memo,
    '01086427531': '노쇼 2번. 전날 전화로 꼭 확인',
  };
  return { shop, jobs, bookings, notes, reviews: demoReviews(shopId, jobs, kit, st[3]), quotes: demoQuotes(shopId, industry) };
}

/** 결제 끝난 일 중 몇 건에 남긴 후기. 두 건은 비워 둬서 시연 버튼으로 새 후기가 들어오게 한다. */
function demoReviews(shopId: string, jobs: Job[], kit: DemoKit, doneLabel: string): Review[] {
  const paid = jobs.filter((j) => j.stage === 4);
  const after = (j: Job, h: number) => iso(new Date(Math.min(Date.now(), new Date(j.payment!.paidAt).getTime() + h * 3600000)));
  const hours = [3, 5, 20, 30, 8];
  // paid[] 안에서 어느 일에 남긴 후기인지. [2]는 extras[2]에 동의한 일, [3]은 extras[1]을 거절한 일.
  const order = [4, 1, 2, 5, 3];
  return kit.reviews.map(([rating, text, reply], i) => {
    const j = paid[order[i]];
    return {
      id: `demo-rv-${i + 1}`,
      shopId,
      jobId: j.id,
      customerPhone: j.customerPhone,
      rating,
      text,
      photos: i === 0 ? [P?.after ?? pic(doneLabel, 150)] : [],
      service: j.service,
      createdAt: after(j, hours[i]),
      reply: reply ? { text: reply, at: after(j, hours[i] + 2) } : undefined,
    };
  });
}

function demoProfile(kit: DemoKit, industry: IndustryId): ShopProfile {
  const sd = seatDefault(industry);
  const [open, close] = kit.hours ?? ['09:00', '20:00'];
  const closed = kit.closed ?? [6];
  return {
    coverUri: P?.cover ?? pic(kit.name, 205, true),
    logoUri: P?.logo,
    intro: kit.intro,
    tags: kit.tags,
    hours: DAYS.map((_, i) => ({ closed: closed.includes(i), open, close })),
    menu: kit.menu.map(([name, price, minutes, note = '', from = false], i) => ({ id: `m${i + 1}`, name, price, from, minutes, note, ...(sd.drop ? { drop: true, readyDays: sd.readyDays } : {}) })),
    gallery: P
      ? P.gallery.map((g, i) => ({ id: `g${i + 1}`, ...g }))
      : kit.gallery.map((c, i) => ({ id: `g${i + 1}`, uri: pic(c, 200 + i * 60), caption: c })),
    notice: '',
    booking: { auto: true, slot: kit.slot ?? 30, capacity: kit.capacity ?? 2, seats: [{ id: 'main', name: sd.name, count: kit.capacity ?? sd.count, ...(sd.dayCap ? { dayCap: sd.dayCap } : {}) }], buffer: 0, days: 14, breakFrom: '12:00', breakTo: '13:00', replyHours: 3, remindDayBefore: true, remindHourBefore: true, noshowGuard: true },
    blocks: [
      { id: 'blk1', date: openDay(3, closed), from: '14:00', to: '16:00', reason: '장비 점검' },
      { id: 'blk2', date: openDay(6, closed), from: '', to: '', reason: '개인 사정' },
    ],
  };
}

/** 오늘부터 k일 뒤, 쉬는 날이면 다음 영업일 (closed: 0 월 … 6 일) */
function openDay(k: number, closed: number[]) {
  let x = addDaysYmd(ymd(new Date()), k);
  for (let i = 0; i < 7 && closed.includes((fromYmd(x).getDay() + 6) % 7); i++) x = addDaysYmd(x, 1);
  return x;
}

function demoBookings(shopId: string, jobs: Job[], kit: DemoKit, profile: ShopProfile): Booking[] {
  const today = ymd(new Date());
  const d = (n: number) => addDaysYmd(today, n);
  const n = new Date();
  const soon = (plus: number) => hhmm(Math.max(0, Math.min(Math.ceil((n.getHours() * 60 + n.getMinutes()) / 30) * 30 + plus, 23 * 60 + 30)));
  const closed = kit.closed ?? [6];
  const open = (k: number) => openDay(k, closed);
  const [o, c] = (kit.hours ?? ['09:00', '20:00']).map(toMin);
  /** 영업시간 안에 들어가게 맞춘 시작 시간 */
  const fit = (want: string, minutes: number) => hhmm(Math.max(o, Math.min(toMin(want), Math.floor((c - Math.min(minutes, c - o)) / 30) * 30)));
  const t = iso(minsAgo(40));
  const it = kit.items;
  const menu = profile.menu;
  const paid = menu.filter((m) => m.price > 0);
  const pm = (i: number) => paid[Math.min(i, paid.length - 1)];
  const top = [...paid].sort((a, b) => b.price - a.price)[0];
  const b = (id: string, m: ShopProfile['menu'][number], p: Partial<Booking> & Pick<Booking, 'customerPhone' | 'item' | 'date' | 'status'> & { time: string }): Booking => ({
    id: 'demo-bk-' + id, shopId, menuId: m.id, service: m.name, price: m.price, from: m.from, minutes: m.minutes, request: '', createdAt: t, updatedAt: t,
    ...p, time: p.status === 'confirmed' && p.date === today ? p.time : fit(p.time, m.minutes),
  });
  const second = jobs.find((j) => j.stage === 1);
  if (second) second.bookingId = 'demo-bk-10';
  const late = hhmm(c - 30);
  const earlier = fit(hhmm(c - 150), pm(0).minutes);
  return [
    b('1', pm(1), { customerPhone: '01024681357', item: it[8], request: kit.requests[0], date: open(1), time: '10:00', status: 'confirmed', createdAt: iso(minsAgo(6)) }),
    b('2', top, { customerPhone: '01086427531', item: it[9], request: kit.requests[1], date: open(2), time: '15:00', status: 'confirmed', createdAt: iso(minsAgo(150)) }),
    { ...b('3', pm(0), { customerPhone: '01023457788', item: it[0], date: open(1), time: earlier, status: 'proposed', fromConfirmed: true, proposed: { date: open(1), time: earlier }, reason: `${late}은 마감이 가까워 ${pm(0).minutes}분 작업이 어려워요` }), time: late },
    b('4', pm(1), { customerPhone: '01011112222', item: it[5], request: kit.requests[2], date: today, time: soon(60), status: 'confirmed' }),
    b('5', pm(0), { customerPhone: '01044445555', item: it[6], date: today, time: soon(150), status: 'confirmed' }),
    b('6', menu[4]?.price ? menu[4] : pm(0), { customerPhone: '01033334444', item: it[3], date: open(1), time: '09:30', status: 'confirmed' }),
    b('7', pm(2), { customerPhone: '01077778888', item: it[7], date: open(1), time: '13:00', status: 'confirmed' }),
    b('8', pm(0), { customerPhone: '01066667777', item: it[4], date: open(3), time: '11:00', status: 'confirmed' }),
    b('9', pm(1), { customerPhone: '01099990000', item: it[10], date: open(4), time: '10:30', status: 'confirmed' }),
    // 지난 기록: 노쇼 · 손님 취소 · 거절
    b('11', pm(0), { customerPhone: '01086427531', item: it[9], date: d(-9), time: '11:00', status: 'noshow' }),
    b('12', pm(1), { customerPhone: '01086427531', item: it[9], date: d(-23), time: '15:00', status: 'noshow' }),
    b('13', pm(0), { customerPhone: '01023457788', item: it[0], date: d(-5), time: '10:00', status: 'cancelled', cancelledBy: 'customer', reason: '일정이 생겼어요' }),
    b('14', menu[3]?.price ? menu[3] : pm(0), { customerPhone: '01055550123', item: it[1], date: d(-2), time: '16:00', status: 'declined', reason: '그 시간은 예약이 꽉 찼어요' }),
    ...(second
      ? [{ ...b('10', menu.find((m) => m.name === second.service) ?? pm(1), { customerPhone: second.customerPhone, item: second.item, date: today, time: '', status: 'done', jobId: second.id }), time: soon(-60) }]
      : []),
  ];
}

/** 견적 시연: [어떤 일, 장소·크기, 손님이 적은 내용] 세 건 + 견적서 항목 */
const QUOTE_SAMPLES: Partial<Record<IndustryId, { asks: [string, string, string][]; lines: QuoteLine[]; days: number }>> = {
  home: {
    asks: [
      ['주방 싱크대 교체', '아파트 24평 · 주방', '상판이 들떠 있어요. 상부장은 두고 하부장·상판만 바꾸고 싶어요.'],
      ['도배·장판', '빌라 20평 · 방 3개', '이사 들어가기 전에 전체 도배랑 장판을 하고 싶어요.'],
      ['욕실 전체 리모델링', '아파트 32평 · 욕실 1곳', '20년 된 욕실이에요. 욕조를 빼고 샤워부스로 바꾸고 싶어요.'],
    ],
    lines: [{ name: '철거·폐기물 처리', amount: 800000 }, { name: '방수', amount: 600000 }, { name: '타일 시공', amount: 2200000 }, { name: '도기·수전', amount: 1500000 }, { name: '샤워부스', amount: 900000 }],
    days: 5,
  },
  plumb: {
    asks: [
      ['욕실 누수 점검', '아파트 24평 · 욕실', '아랫집 천장에 물 자국이 생겼대요.'],
      ['싱크대 배수관 교체', '빌라 · 주방', '배수관에서 냄새가 올라와요.'],
      ['보일러 교체', '아파트 24평', '보일러 아래로 물이 새요. 15년 썼어요.'],
    ],
    lines: [{ name: '보일러 본체', amount: 750000 }, { name: '설치·배관 연결', amount: 250000 }, { name: '기존 보일러 철거', amount: 50000 }],
    days: 1,
  },
  move: {
    asks: [
      ['원룸 이사', '원룸 → 투룸 · 같은 구', '짐이 많지 않아요. 1톤이면 될 것 같아요.'],
      ['사무실 이사', '사무실 15평 · 3층', '책상 6개, 복합기 1대가 있어요.'],
      ['포장이사', '24평 → 32평 · 엘리베이터 있음', '피아노가 1대 있어요. 다음 달 말 이사예요.'],
    ],
    lines: [{ name: '포장이사 (5톤)', amount: 1300000 }, { name: '사다리차', amount: 200000 }, { name: '피아노 운반', amount: 150000 }],
    days: 1,
  },
  body: {
    asks: [
      ['앞 범퍼 긁힘', '아반떼 · 앞 범퍼 오른쪽', '주차하다 긁었어요. 사진 보시고 대략 얼마인지 궁금해요.'],
      ['문 찌그러짐', '쏘나타 · 운전석 문', '문콕이 크게 났어요.'],
      ['뒤 범퍼·트렁크 판금 도색', '그랜저 · 뒤쪽', '후진하다 기둥에 부딪혔어요.'],
    ],
    lines: [{ name: '뒤 범퍼 판금·도색', amount: 350000 }, { name: '트렁크 도색', amount: 300000 }, { name: '부품 탈착', amount: 80000 }],
    days: 3,
  },
  furniture: {
    asks: [
      ['소파 가죽 보수', '3인 소파', '팔걸이 가죽이 갈라졌어요.'],
      ['서랍장 레일 교체', '5단 서랍장', '서랍 두 개가 잘 안 닫혀요.'],
      ['원목 식탁 상판 재도장', '4인 식탁 · 1200x800', '뜨거운 냄비 자국이랑 긁힘이 많아요.'],
    ],
    lines: [{ name: '상판 샌딩·재도장', amount: 180000 }, { name: '방문 수거·배송', amount: 50000 }],
    days: 7,
  },
};

/** 시연: 가게가 보내는 견적서 항목 (견적 시연 예시가 없는 업종은 업종 예시 값 한 줄) */
export function demoQuoteLines(industry: IndustryId): { lines: QuoteLine[]; days: number } {
  const s = QUOTE_SAMPLES[industry];
  if (s) return { lines: s.lines, days: s.days };
  const ind = industryOf(industry);
  return { lines: [{ name: ind.serviceHint, amount: ind.priceHint }], days: 1 };
}

/** 견적 받는 업종의 시연 가게: 새 요청 · 방문 예정 · 견적 보냄 한 건씩 */
function demoQuotes(shopId: string, industry: IndustryId): Quote[] {
  const s = QUOTE_SAMPLES[industry];
  if (!s || !QUOTE_INDUSTRIES.includes(industry)) return [];
  const today = ymd(new Date());
  const base = (i: number, phone: string, hoursAgo: number): Quote => {
    const [title, area, detail] = s.asks[i];
    const t = iso(new Date(Date.now() - hoursAgo * 3600000));
    return {
      id: `demo-quote-${i}`, shopId, customerPhone: phone, title, area, detail, wantDate: addDaysYmd(today, 14 + i * 7),
      photos: P ? [P.front, P.scratch ?? P.after].filter(Boolean) : [], status: 'requested', items: [], createdAt: t, updatedAt: t,
    };
  };
  const total = s.lines.reduce((a, l) => a + l.amount, 0);
  return [
    base(0, '01024681357', 2),
    { ...base(1, '01035792468', 26), status: 'visit', visit: { date: addDaysYmd(today, 1), time: '10:00', note: '현관 비밀번호는 문자로 알려 주세요' } },
    {
      ...base(2, '01046813579', 50), status: 'quoted', items: s.lines, total, startDate: addDaysYmd(today, 10), days: s.days,
      validUntil: addDaysYmd(today, 5), note: '자재 값이 바뀌면 시작 전에 먼저 말씀드려요.', quotedAt: iso(new Date(Date.now() - 20 * 3600000)),
    },
  ];
}
