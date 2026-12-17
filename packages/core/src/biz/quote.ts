import { addDaysYmd, ymd } from './booking';
import type { IndustryId } from './industries';
import { won } from './money';
import { hasLink } from './words';

/**
 * 견적: 인테리어·설비·이사처럼 와서 보거나 사진을 봐야 값이 나오는 일.
 * 손님이 요청 → (가게가 보러 갈 날 잡기) → 가게가 견적서 보냄 → 손님이 수락하면 맡은 일이 된다.
 * 서버(supabase/migrations/20270109000000_quotes.sql)와 같은 규칙.
 */
export type QuoteStatus = 'requested' | 'visit' | 'quoted' | 'accepted' | 'declined' | 'cancelled';
/** 화면에서 쓰는 상태: 유효기간이 지난 견적은 'expired' */
export type QuoteView = QuoteStatus | 'expired';
export type QuoteLine = { name: string; amount: number };

export type Quote = {
  id: string;
  shopId: string;
  customerPhone: string;
  /** 무슨 일인지 (예: 욕실 전체 리모델링) */
  title: string;
  /** 어디·얼마나 (예: 아파트 32평 · 욕실) */
  area: string;
  detail: string;
  /** 원하는 시작 날 (없으면 '') */
  wantDate: string;
  photos: string[];
  status: QuoteStatus;
  /** 가게가 보러 갈 날 */
  visit?: { date: string; time: string; note: string };
  items: QuoteLine[];
  total?: number;
  startDate?: string;
  days?: number;
  validUntil?: string;
  note?: string;
  quotedAt?: string;
  /** 수락해서 생긴 맡은 일 */
  jobId?: string;
  closedBy?: 'customer' | 'owner';
  reason?: string;
  createdAt: string;
  updatedAt: string;
};

export const QUOTE_RULES = {
  title: 40, area: 40, detail: 1000, photos: 6, visitNote: 200, note: 300, reason: 100,
  lines: 20, lineName: 40, lineMax: 100_000_000, totalMin: 1000, totalMax: 500_000_000,
  visitAheadDays: 60, wantAheadDays: 365, days: 365,
  /** 견적 유효기간 고르기 (일) */
  validDays: [3, 7, 14, 30] as const,
  /** 한 손님이 하루에 보낼 수 있는 요청 */
  perDay: 10,
} as const;

/** 처음부터 견적을 받는 업종 (가게가 끄고 켤 수 있다) */
export const QUOTE_INDUSTRIES: IndustryId[] = ['home', 'plumb', 'move', 'body', 'furniture'];

/** 이 가게가 앱으로 견적을 받는지: 가게가 정한 값, 없으면 업종 기본값 */
export const quoteOn = (shop: { industry: string; profile?: { quote?: boolean } } | null | undefined): boolean =>
  !!shop && (shop.profile?.quote ?? QUOTE_INDUSTRIES.includes(shop.industry as IndustryId));

const today = () => ymd(new Date());

export function quoteView(q: Quote, day = today()): QuoteView {
  if (q.status === 'quoted' && q.validUntil && q.validUntil < day) return 'expired';
  return q.status;
}

/** 아직 답을 기다리는 견적 (손님은 같은 가게에 하나만) */
export const quoteOpen = (q: Quote, day = today()) => ['requested', 'visit', 'quoted'].includes(quoteView(q, day));

export const QUOTE_LABEL: Record<QuoteView, string> = {
  requested: '견적 요청',
  visit: '방문 예정',
  quoted: '견적 도착',
  accepted: '수락함',
  declined: '가게가 거절',
  cancelled: '요청 취소',
  expired: '기한 지남',
};

/** 손님 쪽 한 줄 안내 */
export function quoteHeadline(q: Quote, shopName: string, day = today()): string {
  const v = quoteView(q, day);
  if (v === 'requested') return `${shopName}에서 보고 있어요. 견적이 오면 알려 드려요.`;
  if (v === 'visit' && q.visit) return `${md(q.visit.date)} ${q.visit.time}에 보러 와요.`;
  if (v === 'quoted') return `견적 ${won(q.total ?? 0)} · ${md(q.validUntil ?? '')}까지 답해 주세요.`;
  if (v === 'accepted') return '수락했어요. 맡긴 일에서 진행을 볼 수 있어요.';
  if (v === 'declined') return q.reason ? `가게가 거절했어요 · ${q.reason}` : '가게가 이번 일은 어렵다고 했어요.';
  if (v === 'cancelled') return '요청을 거뒀어요.';
  return '견적 유효기간이 지났어요. 다시 요청해 주세요.';
}

export const md = (d: string) => (d ? `${Number(d.slice(5, 7))}월 ${Number(d.slice(8, 10))}일` : '');

export type QuoteRequest = { title: string; area: string; detail: string; wantDate: string; photos: string[] };

/** 손님 요청을 확인 (틀리면 손님에게 보일 문장) */
export function checkRequest(x: QuoteRequest, day = today()): string {
  const t = x.title.trim();
  if (t.length < 2) return '어떤 일인지 2자 이상 적어 주세요.';
  if (t.length > QUOTE_RULES.title) return `어떤 일인지는 ${QUOTE_RULES.title}자까지 적을 수 있어요.`;
  if (x.area.trim().length > QUOTE_RULES.area) return `장소·크기는 ${QUOTE_RULES.area}자까지 적을 수 있어요.`;
  if (x.detail.trim().length > QUOTE_RULES.detail) return `자세한 내용은 ${QUOTE_RULES.detail}자까지 적을 수 있어요.`;
  if ([t, x.area, x.detail].some(hasLink)) return '견적 요청에는 주소(링크)를 넣을 수 없어요.';
  if (x.photos.length > QUOTE_RULES.photos) return `사진은 ${QUOTE_RULES.photos}장까지 올릴 수 있어요.`;
  if (x.wantDate && (x.wantDate < day || x.wantDate > addDaysYmd(day, QUOTE_RULES.wantAheadDays))) return '원하는 날을 다시 골라 주세요.';
  return '';
}

export type QuoteDraft = { items: QuoteLine[]; startDate: string; days: number; validDays: number; note: string };

/** 사장님 견적서를 확인하고 합계를 돌려준다 */
export function checkDraft(x: QuoteDraft, day = today()): { error: string; total: number } {
  const bad = (error: string) => ({ error, total: 0 });
  const lines = x.items.map((l) => ({ name: l.name.trim(), amount: l.amount })).filter((l) => l.name || l.amount);
  if (!lines.length || lines.length > QUOTE_RULES.lines) return bad(`견적 항목을 1~${QUOTE_RULES.lines}줄로 적어 주세요.`);
  for (const l of lines) {
    if (!l.name || l.name.length > QUOTE_RULES.lineName) return bad(`항목 이름을 1~${QUOTE_RULES.lineName}자로 적어 주세요.`);
    if (hasLink(l.name)) return bad('견적서에는 주소(링크)를 넣을 수 없어요.');
    if (!Number.isInteger(l.amount) || l.amount < 0 || l.amount > QUOTE_RULES.lineMax) return bad(`'${l.name}' 금액을 다시 적어 주세요.`);
  }
  const total = lines.reduce((s, l) => s + l.amount, 0);
  if (total < QUOTE_RULES.totalMin || total > QUOTE_RULES.totalMax) return bad(`합계는 ${won(QUOTE_RULES.totalMin)}부터 ${won(QUOTE_RULES.totalMax)}까지예요.`);
  if (x.startDate && x.startDate < day) return bad('시작 날은 오늘부터 고를 수 있어요.');
  if (x.days && (!Number.isInteger(x.days) || x.days < 1 || x.days > QUOTE_RULES.days)) return bad('걸리는 날을 다시 적어 주세요.');
  if (x.note.trim().length > QUOTE_RULES.note) return bad(`안내는 ${QUOTE_RULES.note}자까지 적을 수 있어요.`);
  if (hasLink(x.note)) return bad('견적서에는 주소(링크)를 넣을 수 없어요.');
  return { error: '', total };
}

/** 견적서를 보낸 상태로 (시연판·서버 결과를 앱에 반영할 때 같은 모양) */
export function applyDraft(q: Quote, x: QuoteDraft, at: string, day = today()): Quote {
  const { total } = checkDraft(x, day);
  return {
    ...q,
    status: 'quoted',
    items: x.items.map((l) => ({ name: l.name.trim(), amount: l.amount })).filter((l) => l.name),
    total,
    startDate: x.startDate || undefined,
    days: x.days || undefined,
    validUntil: addDaysYmd(day, x.validDays),
    note: x.note.trim() || undefined,
    quotedAt: at,
    updatedAt: at,
  };
}

/** 수락할 때 맡은 일에 남는 기록 (서버 quote_accept 와 같은 문장) */
export function acceptEvent(q: Quote): string {
  const bits = [`손님이 견적을 수락했어요 · 합계 ${won(q.total ?? 0)}`];
  if (q.startDate) bits.push(`시작 예정 ${md(q.startDate)}`);
  if (q.days) bits.push(`${q.days}일`);
  return bits.join(' · ');
}
