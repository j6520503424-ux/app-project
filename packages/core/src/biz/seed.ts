import { maskKrPhone } from '../phone';
import { won } from './money';
import { payoutDate, TIERS } from './tier';
import { addDaysYmd, fromYmd, ymd, type Booking } from './booking';
import { DAYS, type ShopProfile } from './profile';
import type { Extra, Job, Photo, Shop, Stage } from './types';
import { SEED_VERSION, type Notes } from './store';
import type { Review } from './reviews';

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
  logo: string;
  gallery: { uri: string; caption: string }[];
  front: string;
  scratch: string;
  after: string;
  hood: string;
  seat: string;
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
};

export function demoSeed(ownerId: string, photos?: DemoPhotos): { shop: Shop; jobs: Job[]; bookings: Booking[]; notes: Notes; reviews: Review[] } {
  P = photos;
  const shopId = 'demo-shop-' + ownerId;
  const shop: Shop = {
    id: shopId,
    ownerId,
    industry: 'carwash',
    name: '반짝 손세차',
    phone: '0312345678',
    address: '경기 수원시 팔달구 효원로 1',
    addressDetail: '1층',
    bizNo: '1248100998',
    ownerName: '김사장',
    bankAccount: { bank: '카카오뱅크', account: '3333012345678', holder: '김사장', bankbookUri: pic('통장 사본', 210) },
    profile: demoProfile(),
    seed: SEED_VERSION,
    createdAt: iso(at(20, 10)),
  };
  const st = ['예약', '입고', '세차 중', '세차 완료', '출고'];
  const tier = TIERS[0];

  const specs: Spec[] = [
    // 진행 중
    { phone: '01023457788', item: '아반떼 · 12가 3456', service: '외부 손세차', price: 30000, stage: 0, start: minsAgo(4) },
    { phone: '01055550123', item: '쏘나타 · 34나 5678', service: '손세차 + 실내 청소', price: 50000, stage: 1, start: minsAgo(25), note: '조수석 문 아래 긁힘 있음' },
    {
      phone: '01098761234', item: '그랜저 · 56다 7890', service: '디테일링 세차', price: 120000, stage: 2, start: minsAgo(70),
      extra: { title: '유리막 코팅', amount: 200000, reason: '보닛·지붕 도장 산화가 있어요. 코팅하면 광택이 6개월 이상 가요.', alt: '세차만 하고 코팅은 안 할게요', status: 'pending', photoUri: P?.hood ?? pic('보닛 산화', 20) },
    },
    {
      phone: '01033334444', item: '투싼 · 78라 1234', service: '손세차 + 실내 청소', price: 50000, stage: 2, start: minsAgo(110),
      extra: { title: '실내 스팀 세척', amount: 40000, reason: '뒷좌석에 음료 얼룩이 넓게 배어 있어요.', alt: '얼룩 부분만 닦을게요', status: 'approved', photoUri: P?.seat ?? pic('시트 얼룩', 40) },
    },
    { phone: '01066667777', item: 'K5 · 90마 2468', service: '외부 손세차', price: 30000, stage: 3, start: minsAgo(150) },
    // 결제 끝난 일 (이번 달)
    { phone: '01055550123', item: '쏘나타 · 34나 5678', service: '외부 손세차', price: 30000, stage: 4, start: minsAgo(260) },
    { phone: '01011112222', item: '카니발 · 11바 3579', service: '손세차 + 실내 청소', price: 70000, stage: 4, start: at(1, 14) },
    { phone: '01098761234', item: '그랜저 · 56다 7890', service: '외부 손세차', price: 35000, stage: 4, start: at(3, 11),
      extra: { title: '철분·타르 제거', amount: 20000, reason: '휠과 하부에 철분이 많이 붙어 있어요.', alt: '', status: 'approved' } },
    { phone: '01044445555', item: '모닝 · 22사 4680', service: '외부 손세차', price: 25000, stage: 4, start: at(5, 16) },
    { phone: '01033334444', item: '투싼 · 78라 1234', service: '외부 손세차', price: 30000, stage: 4, start: at(8, 10) },
    { phone: '01077778888', item: '팰리세이드 · 33아 5791', service: '디테일링 세차', price: 150000, stage: 4, start: at(10, 13),
      extra: { title: '실내 스팀 세척', amount: 40000, reason: '아이 카시트 자리에 우유 얼룩이 있어요.', alt: '', status: 'declined' } },
    { phone: '01011112222', item: '카니발 · 11바 3579', service: '외부 손세차', price: 35000, stage: 4, start: at(12, 15) },
  ];

  const jobs = specs.map((sp, n): Job => {
    const id = `demo-job-${n + 1}`;
    const t = (mins: number) => iso(new Date(sp.start.getTime() + mins * 60000));
    const events: Job['events'] = [{ at: iso(sp.start), text: `접수 · ${maskKrPhone(sp.phone)} 손님` }];
    const photos: Photo[] = [];
    const extras: Extra[] = [];
    let total = sp.price;
    if (sp.stage >= 1) {
      photos.push({ id: id + '-b1', uri: P?.front ?? pic('입고 · 앞', 200 + n * 9), kind: 'before', at: t(2) }, { id: id + '-b2', uri: P?.scratch ?? pic('입고 · 옆', 170 + n * 9), kind: 'before', at: t(3) });
      events.push({ at: t(4), text: `${st[1]} 기록을 손님에게 보냈어요 (사진 2장)` });
    }
    if (sp.stage >= 2) events.push({ at: t(6), text: `${st[2]} · 시작 알림을 보냈어요` });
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
      photos.push({ id: id + '-a1', uri: P?.after ?? pic('세차 완료', 150 + n * 9), kind: 'after', at: t(55) });
      events.push({ at: t(56), text: `${st[3]} · 완료 알림과 결제 요청 ${won(total)}을 보냈어요` });
    }
    let payment: Job['payment'];
    if (sp.stage === 4) {
      const paidAt = new Date(sp.start.getTime() + 75 * 60000);
      const fee = Math.round(total * tier.rate);
      payment = { total, rate: tier.rate, fee, payout: total - fee, paidAt: iso(paidAt), payoutOn: iso(payoutDate(tier, paidAt)) };
      events.push({ at: iso(paidAt), text: `결제 완료 ${won(total)} · ${st[4]}` });
    }
    const last = events[events.length - 1].at;
    return { id, shopId, customerPhone: sp.phone, item: sp.item, service: sp.service, basePrice: sp.price, note: sp.note ?? '', stage: sp.stage, photos, extras, events, payment, createdAt: iso(sp.start), updatedAt: last };
  });

  const bookings = demoBookings(shopId, jobs);
  const notes: Notes = {
    '01011112222': '3열까지 매트 따로 털어 달라고 하심. 현금영수증 필요',
    '01086427531': '노쇼 2번. 전날 전화로 꼭 확인',
  };
  return { shop, jobs, bookings, notes, reviews: demoReviews(shopId, jobs) };
}

/** 결제 끝난 일 중 몇 건에 남긴 후기. 두 건은 비워 둬서 시연 버튼으로 새 후기가 들어오게 한다. */
function demoReviews(shopId: string, jobs: Job[]): Review[] {
  const paid = jobs.filter((j) => j.stage === 4);
  const after = (j: Job, h: number) => iso(new Date(Math.min(Date.now(), new Date(j.payment!.paidAt).getTime() + h * 3600000)));
  const spec: { rating: Review['rating']; text: string; photo?: boolean; reply?: string; hours: number }[] = [
    { rating: 5, text: '맡길 때 차 사진을 먼저 보내 주셔서 믿음이 갔어요. 끝나고 완료 사진도 바로 와서 좋았습니다.', photo: true, hours: 3 },
    { rating: 4, text: '3열까지 꼼꼼하게 해 주셨어요. 다만 생각보다 30분 정도 더 걸렸네요.', reply: '3열까지 맡겨 주셔서 감사해요! 시간은 미리 말씀드렸어야 했는데 죄송합니다. 다음엔 시작할 때 끝나는 시간을 꼭 알려 드릴게요.', hours: 5 },
    { rating: 5, text: '철분 제거 전에 사진으로 보여 주고 물어봐 주셔서 좋았어요. 휠이 새것 같아요.', reply: '좋게 봐 주셔서 감사합니다. 또 들러 주세요!', hours: 20 },
    { rating: 3, text: '세차는 깔끔한데 실내 스팀은 거절했더니 시트 얼룩이 그대로라 조금 아쉬워요.', hours: 30 },
    { rating: 5, text: '모닝인데도 대충 안 하시고 정성껏 해 주셨어요. 가격도 적당해요.', reply: '작은 차도 똑같이 소중하죠. 감사합니다!', hours: 8 },
  ];
  const order = [4, 1, 2, 5, 3]; // paid[] 안에서 어느 일에 남긴 후기인지 (투싼·카니발·그랜저·팰리세이드·모닝)
  return spec.map((s, i) => {
    const j = paid[order[i]];
    return {
      id: `demo-rv-${i + 1}`,
      shopId,
      jobId: j.id,
      customerPhone: j.customerPhone,
      rating: s.rating,
      text: s.text,
      photos: s.photo ? [P?.after ?? pic('세차 완료', 150)] : [],
      service: j.service,
      createdAt: after(j, s.hours),
      reply: s.reply ? { text: s.reply, at: after(j, s.hours + 2) } : undefined,
    };
  });
}

function demoProfile(): ShopProfile {
  const m = (id: string, name: string, price: number, minutes: number, note = '', from = false) => ({ id, name, price, from, minutes, note });
  return {
    coverUri: P?.cover ?? pic('반짝 손세차', 205, true),
    logoUri: P?.logo,
    intro: '손세차만 12년째 하고 있어요. 맡기실 때 차 상태를 사진으로 먼저 보내 드리고, 추가 작업은 꼭 여쭤보고 해요. 실내 청소는 시트 커버까지 꼼꼼하게 해 드려요.',
    tags: ['주차 가능', '예약 우선', '당일 완료', '완료 사진 보내드림', '10년 이상 경력'],
    hours: DAYS.map((_, i) => ({ closed: i === 6, open: '09:00', close: '20:00' })),
    menu: [
      m('m1', '외부 손세차', 30000, 40, '중형 기준 · SUV 5,000원 추가'),
      m('m2', '손세차 + 실내 청소', 50000, 80, '매트·시트·트렁크까지'),
      m('m3', '디테일링 세차', 120000, 180, '휠·도어 안쪽·엔진룸 포함', true),
      m('m4', '철분·타르 제거', 20000, 30),
      m('m5', '실내 스팀 세척', 40000, 60, '시트 얼룩·냄새', true),
      m('m6', '유리막 코팅', 200000, 240, '6개월 이상 유지', true),
    ],
    gallery: P
      ? P.gallery.map((g, i) => ({ id: `g${i + 1}`, ...g }))
      : [
          { id: 'g1', uri: pic('광택 작업', 200), caption: '광택 작업' },
          { id: 'g2', uri: pic('실내 세척', 30), caption: '실내 세척' },
          { id: 'g3', uri: pic('휠 세척', 260), caption: '휠 세척' },
          { id: 'g4', uri: pic('코팅 후', 160), caption: '코팅 후' },
        ],
    notice: '',
    booking: { auto: false, slot: 30, capacity: 2, days: 14, breakFrom: '12:00', breakTo: '13:00', replyHours: 3, remindDayBefore: true, remindHourBefore: true, noshowGuard: true },
    blocks: [
      { id: 'blk1', date: openDay(3), from: '14:00', to: '16:00', reason: '장비 점검' },
      { id: 'blk2', date: openDay(6), from: '', to: '', reason: '개인 사정' },
    ],
  };
}

/** 오늘부터 k일 뒤, 일요일(쉬는 날)이면 다음 날 */
function openDay(k: number) {
  let x = addDaysYmd(ymd(new Date()), k);
  while (fromYmd(x).getDay() === 0) x = addDaysYmd(x, 1);
  return x;
}

function demoBookings(shopId: string, jobs: Job[]): Booking[] {
  const today = ymd(new Date());
  const d = (n: number) => addDaysYmd(today, n);
  const n = new Date();
  const soon = (plus: number) => {
    const m = Math.max(0, Math.min(Math.ceil((n.getHours() * 60 + n.getMinutes()) / 30) * 30 + plus, 23 * 60 + 30));
    return `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;
  };
  const open = openDay;
  const t = iso(minsAgo(40));
  const b = (id: string, p: Partial<Booking> & Pick<Booking, 'customerPhone' | 'service' | 'price' | 'item' | 'date' | 'time' | 'status'>): Booking => ({
    id: 'demo-bk-' + id, shopId, from: false, minutes: 60, request: '', createdAt: t, updatedAt: t, ...p,
  });
  const sonata = jobs.find((j) => j.item.startsWith('쏘나타') && j.stage === 1);
  if (sonata) sonata.bookingId = 'demo-bk-10';
  return [
    b('1', { customerPhone: '01024681357', menuId: 'm2', service: '손세차 + 실내 청소', price: 50000, minutes: 80, item: '스포티지 · 45거 1122', request: '강아지 털이 많아요', date: open(1), time: '10:00', status: 'requested', createdAt: iso(minsAgo(6)) }),
    b('2', { customerPhone: '01086427531', menuId: 'm6', service: '유리막 코팅', price: 200000, from: true, minutes: 240, item: 'G80 · 89더 5566', request: '새 차예요. 출고 3일 됐어요', date: open(2), time: '15:00', status: 'requested', createdAt: iso(minsAgo(150)) }),
    b('3', { customerPhone: '01013572468', menuId: 'm1', service: '외부 손세차', price: 30000, minutes: 40, item: '레이 · 67너 3344', date: open(1), time: '19:30', status: 'proposed', proposed: { date: open(1), time: '17:30' }, reason: '19:30은 마감이라 40분 작업이 어려워요' }),
    b('4', { customerPhone: '01011112222', menuId: 'm2', service: '손세차 + 실내 청소', price: 50000, minutes: 80, item: '카니발 · 11바 3579', request: '3열까지 부탁드려요', date: today, time: soon(60), status: 'confirmed' }),
    b('5', { customerPhone: '01044445555', menuId: 'm1', service: '외부 손세차', price: 30000, minutes: 40, item: '모닝 · 22사 4680', date: today, time: soon(150), status: 'confirmed' }),
    b('6', { customerPhone: '01033334444', menuId: 'm5', service: '실내 스팀 세척', price: 40000, from: true, minutes: 60, item: '투싼 · 78라 1234', date: open(1), time: '09:30', status: 'confirmed' }),
    b('7', { customerPhone: '01077778888', menuId: 'm3', service: '디테일링 세차', price: 120000, from: true, minutes: 180, item: '팰리세이드 · 33아 5791', date: open(1), time: '13:00', status: 'confirmed' }),
    b('8', { customerPhone: '01066667777', menuId: 'm1', service: '외부 손세차', price: 30000, minutes: 40, item: 'K5 · 90마 2468', date: open(3), time: '11:00', status: 'confirmed' }),
    b('9', { customerPhone: '01099990000', menuId: 'm2', service: '손세차 + 실내 청소', price: 50000, minutes: 80, item: '셀토스 · 12러 7788', date: open(4), time: '10:30', status: 'confirmed' }),
    // 지난 기록: 노쇼 · 손님 취소
    b('11', { customerPhone: '01086427531', menuId: 'm1', service: '외부 손세차', price: 30000, minutes: 40, item: 'G80 · 89더 5566', date: d(-9), time: '11:00', status: 'noshow' }),
    b('12', { customerPhone: '01086427531', menuId: 'm2', service: '손세차 + 실내 청소', price: 50000, minutes: 80, item: 'G80 · 89더 5566', date: d(-23), time: '15:00', status: 'noshow' }),
    b('13', { customerPhone: '01013572468', menuId: 'm1', service: '외부 손세차', price: 30000, minutes: 40, item: '레이 · 67너 3344', date: d(-5), time: '10:00', status: 'cancelled', cancelledBy: 'customer', reason: '일정이 생겼어요' }),
    b('14', { customerPhone: '01055550123', menuId: 'm4', service: '철분·타르 제거', price: 20000, minutes: 30, item: '쏘나타 · 34나 5678', date: d(-2), time: '16:00', status: 'declined', reason: '그 시간은 예약이 꽉 찼어요' }),
    ...(sonata
      ? [b('10', { customerPhone: sonata.customerPhone, menuId: 'm2', service: sonata.service, price: sonata.basePrice, minutes: 80, item: sonata.item, date: today, time: soon(-60), status: 'done', jobId: sonata.id })]
      : []),
  ];
}
