import { DEFAULT_RULES, type Block, type BookingRules } from './booking';

/**
 * 가게 프로필: 손님이 가게 링크·QR·동네 목록에서 보는 화면.
 * 별점·후기 수는 실제 맡김 결제 뒤 남긴 후기로만 보여 준다 (꾸며 넣을 수 없음).
 */
export type MenuItem = {
  id: string;
  name: string;
  price: number;
  /** true면 "50,000원부터" */
  from: boolean;
  /** 걸리는 시간(분). 0이면 안 보임. 맡겨 두는 일이면 접수에 걸리는 시간 */
  minutes: number;
  note: string;
  /** 쓰는 자리 (예약 설정의 '우리 가게 자리' id). 없으면 첫 자리 */
  seat?: string;
  /** 맡겨 두는 일 (판금·세탁·수리처럼 며칠 걸림): 예약은 맡기는 시간 한 칸만 잡는다 */
  drop?: boolean;
  /** 맡겨 두는 일이 보통 며칠 걸리는지 (손님 화면 안내) */
  readyDays?: number;
};

export type DayHours = { closed: boolean; open: string; close: string };
export type GalleryPhoto = { id: string; uri: string; caption: string };

export type ShopProfile = {
  coverUri?: string;
  logoUri?: string;
  intro: string;
  tags: string[];
  /** 월요일부터 일요일까지 7칸 */
  hours: DayHours[];
  menu: MenuItem[];
  gallery: GalleryPhoto[];
  /** 임시 휴무·이벤트 같은 짧은 알림 */
  notice: string;
  booking: BookingRules;
  /** 막아 둔 날·시간 (손님에게는 '예약 마감'으로만 보임) */
  blocks: Block[];
  /** 앱으로 견적 요청 받기. 없으면 업종 기본값 (quoteOn 참고) */
  quote?: boolean;
};

export const DAYS = ['월', '화', '수', '목', '금', '토', '일'] as const;

export const TAG_OPTIONS = [
  '주차 가능', '예약 우선', '당일 완료', '방문 수거·배달', '출장 가능', '대기 공간 있음',
  '주말 영업', '야간 영업', '카드·간편결제', '완료 사진 보내드림', '10년 이상 경력', '1인 운영',
];

export const MAX = { intro: 300, notice: 80, tags: 5, menu: 30, gallery: 12 } as const;

export function emptyProfile(): ShopProfile {
  return {
    intro: '',
    tags: [],
    hours: DAYS.map((_, i) => ({ closed: i === 6, open: '09:00', close: '19:00' })),
    menu: [],
    gallery: [],
    notice: '',
    booking: DEFAULT_RULES,
    blocks: [],
  };
}

/** 저장된 프로필에 새로 생긴 칸을 기본값으로 채운다. */
export const withDefaults = (p?: Partial<ShopProfile>): ShopProfile => ({
  ...emptyProfile(),
  ...(p ?? {}),
  // 모든 가게 바로 확정: 예전에 '수락 후 확정'으로 저장한 가게도 바로 확정으로 본다.
  booking: { ...DEFAULT_RULES, ...(p?.booking ?? {}), auto: true },
  blocks: p?.blocks ?? [],
});

export const isHHMM = (v: string) => /^([01]\d|2[0-3]):[0-5]\d$/.test(v);

/** 손님 화면 위쪽에 보이는 영업 상태. */
export function openState(hours: DayHours[], d = new Date()): { open: boolean; text: string } {
  const i = (d.getDay() + 6) % 7;
  const h = hours[i];
  if (!h || h.closed) return { open: false, text: '오늘 휴무' };
  const hm = `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
  if (hm < h.open) return { open: false, text: `오늘 ${h.open}에 열어요` };
  if (hm >= h.close) return { open: false, text: '오늘 영업 끝' };
  return { open: true, text: `영업 중 · ${h.close}까지` };
}

/** 영업시간을 줄여서: "월~토 09:00~20:00 · 일 휴무" */
export function hoursSummary(hours: DayHours[]): string[] {
  const key = (h: DayHours) => (h.closed ? '휴무' : `${h.open}~${h.close}`);
  const out: string[] = [];
  let i = 0;
  while (i < 7) {
    let j = i;
    while (j + 1 < 7 && key(hours[j + 1]) === key(hours[i])) j++;
    out.push(`${i === j ? DAYS[i] : `${DAYS[i]}~${DAYS[j]}`} ${key(hours[i])}`);
    i = j + 1;
  }
  return out;
}

/** 프로필 완성도. 빠진 것은 손님이 고를 때 도움이 되는 순서로. */
export function profileScore(p: ShopProfile): { pct: number; missing: string[] } {
  const items: [boolean, string][] = [
    [p.menu.length >= 1, '가격표 넣기'],
    [!!p.coverUri, '대표 사진 올리기'],
    [p.intro.trim().length >= 20, '가게 소개 쓰기 (20자 이상)'],
    [p.gallery.length >= 3, '작업 사진 3장 이상 올리기'],
    [p.tags.length >= 1, '특징 고르기'],
    [!!p.logoUri, '로고 올리기'],
  ];
  const done = items.filter(([ok]) => ok).length;
  return { pct: Math.round((done / items.length) * 100), missing: items.filter(([ok]) => !ok).map(([, t]) => t) };
}

export const priceText = (m: Pick<MenuItem, 'price' | 'from'>) => `${m.price.toLocaleString('ko-KR')}원${m.from ? '부터' : ''}`;
