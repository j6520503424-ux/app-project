import type { Booking } from '../biz/booking';
import { INDUSTRY_IDS, type IndustryId } from '../biz/industries';
import { REVIEW_POINTS, type BlockedUser, type Review } from '../biz/reviews';
import { demoSeed } from '../biz/seed';
import { SEED_VERSION } from '../biz/store';
import { statsOf, type ShopStats } from '../biz/tier';
import type { Job, Shop } from '../biz/types';
import type { Quote } from '../biz/quote';
import { demoPhotoSet } from './photos';
import type { Invite } from './invite';
import { earnLine, vestAt, type PointLine } from './points';

/** 손님 앱에서 보는 가게 하나: 가게·꾸미기, 후기, 그 가게의 예약(빈 시간 계산용, 남의 예약은 시간만 쓴다) */
/** stats: 등급(수수료) 계산용 숫자. 사장님 앱과 같은 식(statsOf)으로 센다. 옛 저장값엔 없을 수 있다. */
export type MarketShop = { shop: Shop; reviews: Review[]; bookings: Booking[]; stats?: ShopStats };
export type { PointLine };

export type MarketData = {
  v: string;
  me: string;
  /** '전국' 또는 시·도 */
  region: string;
  shops: MarketShop[];
  /** 내가 맡긴 일 */
  jobs: Job[];
  /** 포인트 내역. 쓸 수 있는 포인트는 pointState로 계산한다. */
  pointLog: PointLine[];
  /** 찜한 가게 id (최근 찜이 앞) */
  likes?: string[];
  /** 최근 본 가게 id (최근이 앞, 12개까지) */
  recent?: string[];
  /** 최근 검색어 (8개까지) */
  searches?: string[];
  /** 알림함을 마지막으로 본 시각 */
  seenAt?: string;
  /** 가입할 때 넣은 친구 초대 코드 */
  invitedBy?: { code: string; at: string };
  /** 내가 초대한 친구 (최근이 앞) */
  invites?: Invite[];
  /** 내가 신고한 후기 id (나에게는 바로 안 보인다) */
  reported?: string[];
  /** 내가 차단한 사람 (그 사람 후기가 나에게 안 보인다) */
  blocked?: BlockedUser[];
  /** 내 견적 요청 (최근이 앞) */
  quotes?: Quote[];
};

/** 시연 데이터 모양이 바뀌면 올린다. */
export const MARKET_VERSION = `5.${SEED_VERSION}`;

const ago = (h: number) => new Date(Date.now() - h * 3600000).toISOString();

/**
 * 시연 가게 위치: 시·구청 근처의 대략적인 좌표 (실제 가게 위치가 아니다).
 * 실제 서버에서는 사장님이 고른 주소로 서버가 찾아 넣는다.
 */
const DEMO_GEO: [string, number, number][] = [
  ['경기 수원시 팔달구', 37.282, 127.02], ['서울 마포구', 37.556, 126.906], ['경기 성남시 분당구', 37.367, 127.108],
  ['대전 유성구', 36.362, 127.356], ['부산 해운대구', 35.169, 129.131], ['대구 수성구', 35.858, 128.631],
  ['광주 서구', 35.152, 126.89], ['인천 연수구', 37.39, 126.64], ['서울 송파구', 37.514, 127.106],
  ['경기 고양시 일산동구', 37.658, 126.775], ['서울 성동구', 37.544, 127.056], ['서울 종로구', 37.571, 126.992],
  ['전남 순천시', 34.951, 127.523], ['제주 제주시', 33.512, 126.526], ['충북 청주시 흥덕구', 36.636, 127.43],
  ['충남 천안시 서북구', 36.815, 127.106], ['전북 전주시 완산구', 35.818, 127.145], ['경기 용인시 수지구', 37.322, 127.097],
  ['세종', 36.48, 127.289], ['경남 창원시 성산구', 35.222, 128.681], ['강원 원주시', 37.342, 127.92],
  ['경북 포항시 남구', 36.019, 129.343], ['울산 남구', 35.54, 129.33],
];
const demoGeo = (address: string) => {
  const g = DEMO_GEO.find(([p]) => address.startsWith(p));
  return g ? { lat: g[1], lng: g[2] } : {};
};

/**
 * 손님 앱 시연 데이터: 업종마다 예시 가게 1곳(23곳, 전국 여러 지역)과
 * 그중 몇 곳에 내가 맡긴 일·예약·후기.
 *  - 세차장: 세차 중, 사장님이 추가 작업(유리막 코팅)을 물어봄
 *  - 애견미용: 미용 중 (추가 작업 동의함)
 *  - 세탁소: 세탁 완료, 결제 기다림
 *  - 신발 세탁: 결제 끝, 후기 아직
 *  - 안경: 결제 끝, 후기 씀(사장님 답글 있음)
 *  - 예약: 컴퓨터 수리 확정 · 가방 수선 답 기다림 · 썬팅 시간 바꾸자고 함
 */
/** 업종마다 시연 데이터의 id가 같아서(demo-bk-1 …) 가게 이름표를 붙여 겹치지 않게 한다. */
function scoped(ind: IndustryId, d: ReturnType<typeof demoSeed>): ReturnType<typeof demoSeed> {
  const k = (id: string) => `${ind}:${id}`;
  const o = (id: string | undefined) => (id ? k(id) : undefined);
  return {
    ...d,
    bookings: d.bookings.map((b) => ({ ...b, id: k(b.id), jobId: o(b.jobId) })),
    jobs: d.jobs.map((j) => ({ ...j, id: k(j.id), bookingId: o(j.bookingId) })),
    reviews: d.reviews.map((r) => ({ ...r, id: k(r.id), jobId: k(r.jobId) })),
  };
}

export function marketSeed(me: string): MarketData {
  const shops: MarketShop[] = [];
  const jobs: Job[] = [];
  const pointLog: MarketData['pointLog'] = [];
  const mine = (ind: IndustryId, d: ReturnType<typeof demoSeed>) => ({
    job: (i: number) => {
      const j = d.jobs[i];
      if (!j) return;
      const rv = d.reviews.find((r) => r.jobId === j.id);
      if (rv) rv.customerPhone = me;
      jobs.push({ ...j, customerPhone: me });
      return rv;
    },
    booking: (id: string) => {
      const b = d.bookings.find((x) => x.id === `${ind}:demo-bk-${id}`);
      if (b) b.customerPhone = me;
    },
    ind,
  });
  for (const ind of INDUSTRY_IDS) {
    const d = scoped(ind, demoSeed('mk-' + ind, demoPhotoSet(ind), ind));
    // 후기는 모두 포인트를 받은 후기다 (맡김 정책: 후기 1건 500원)
    for (const r of d.reviews) r.points = REVIEW_POINTS;
    const m = mine(ind, d);
    if (ind === 'carwash') m.job(2);
    if (ind === 'pet') m.job(3);
    if (ind === 'wash') m.job(4);
    if (ind === 'shoe') m.job(5);
    if (ind === 'glasses') {
      const rv = m.job(6);
      const paidAt = jobs[jobs.length - 1]?.payment?.paidAt;
      if (rv) pointLog.push(earnLine(`후기 포인트 · ${d.shop.name}`, REVIEW_POINTS, rv.createdAt, paidAt ? vestAt(paidAt, rv.createdAt) : rv.createdAt));
    }
    if (ind === 'pc') m.booking('6');
    if (ind === 'bag') m.booking('1');
    if (ind === 'tint') m.booking('3');
    if (ind === 'carwash') m.booking('13');
    // 입점일을 가게마다 다르게 (새로 연 가게 · 추천순 확인용)
    const n = shops.length;
    const shop = { ...d.shop, ...demoGeo(d.shop.address), createdAt: ago(24 * (n % 4 === 0 ? 3 + n : 40 + n * 11)) };
    shops.push({ shop, reviews: d.reviews, bookings: d.bookings, stats: statsOf(d.jobs, d.reviews) });
  }
  // 가입 포인트는 없다: 친구 초대로 들어오고 첫 결제를 해야 둘 다 1,000P.
  // 친구 초대: 오래전 한 명(포인트가 곧 사라진다고 알려 주는 모습까지), 최근 한 명은 첫 결제까지, 한 명은 가입만 함
  const invites: Invite[] = [
    { phone: '010-****-7730', joinedAt: ago(24 * 2) },
    { phone: '010-****-2481', joinedAt: ago(24 * 20), paidAt: ago(24 * 18) },
    { phone: '010-****-5516', joinedAt: ago(24 * 349), paidAt: ago(24 * 347) },
  ];
  pointLog.push(earnLine('친구 초대 · 010-****-5516 첫 결제', 1000, ago(24 * 347), vestAt(ago(24 * 347), ago(24 * 347))));
  pointLog.push(earnLine('친구 초대 · 010-****-2481 첫 결제', 1000, ago(24 * 18), vestAt(ago(24 * 18), ago(24 * 18))));
  pointLog.sort((a, b) => b.at.localeCompare(a.at));
  return { v: MARKET_VERSION, me, region: '전국', shops, jobs, pointLog, invites };
}
