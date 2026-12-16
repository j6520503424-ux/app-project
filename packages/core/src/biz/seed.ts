import { maskKrPhone } from '../phone';
import { won } from './money';
import { payoutDate, TIERS } from './tier';
import type { Extra, Job, Photo, Shop, Stage } from './types';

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
function pic(label: string, hue: number): string {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="300" height="300"><defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="hsl(${hue},35%,62%)"/><stop offset="1" stop-color="hsl(${hue + 30},30%,38%)"/></linearGradient></defs><rect width="300" height="300" fill="url(#g)"/><g fill="none" stroke="rgba(255,255,255,.85)" stroke-width="8" stroke-linejoin="round"><path d="M48 186 L70 136 Q78 120 96 120 L204 120 Q222 120 230 136 L252 186 Z"/><rect x="40" y="186" width="220" height="40" rx="12"/></g><circle cx="88" cy="228" r="16" fill="rgba(255,255,255,.85)"/><circle cx="212" cy="228" r="16" fill="rgba(255,255,255,.85)"/><text x="150" y="276" text-anchor="middle" font-family="sans-serif" font-size="22" fill="#fff">${label}</text><text x="150" y="44" text-anchor="middle" font-family="sans-serif" font-size="16" fill="rgba(255,255,255,.8)">시연용 사진</text></svg>`;
  return 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg);
}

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

export function demoSeed(ownerId: string): { shop: Shop; jobs: Job[] } {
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
      extra: { title: '유리막 코팅', amount: 200000, reason: '보닛·지붕 도장 산화가 있어요. 코팅하면 광택이 6개월 이상 가요.', alt: '세차만 하고 코팅은 안 할게요', status: 'pending', photoUri: pic('보닛 산화', 20) },
    },
    {
      phone: '01033334444', item: '투싼 · 78라 1234', service: '손세차 + 실내 청소', price: 50000, stage: 2, start: minsAgo(110),
      extra: { title: '실내 스팀 세척', amount: 40000, reason: '뒷좌석에 음료 얼룩이 넓게 배어 있어요.', alt: '얼룩 부분만 닦을게요', status: 'approved', photoUri: pic('시트 얼룩', 40) },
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
      photos.push({ id: id + '-b1', uri: pic('입고 · 앞', 200 + n * 9), kind: 'before', at: t(2) }, { id: id + '-b2', uri: pic('입고 · 옆', 170 + n * 9), kind: 'before', at: t(3) });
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
      photos.push({ id: id + '-a1', uri: pic('세차 완료', 150 + n * 9), kind: 'after', at: t(55) });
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

  return { shop, jobs };
}
