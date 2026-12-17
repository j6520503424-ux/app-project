/**
 * 손님 후기. 맡김으로 결제가 끝난 일(stage 4)에 그 손님만 한 번 쓴다.
 * 사장님은 후기를 지우거나 고칠 수 없고, 답글을 달거나 맡김에 신고만 할 수 있다.
 * 신고해도 맡김이 보고 가리기 전까지는 그대로 보인다.
 */
export type ReviewReport = { reason: string; at: string; status: 'pending' | 'hidden' | 'kept' };

export type Review = {
  id: string;
  shopId: string;
  jobId: string;
  customerPhone: string;
  rating: 1 | 2 | 3 | 4 | 5;
  text: string;
  photos: string[];
  /** 손님이 받은 작업 (후기 위에 작게 보임) */
  service: string;
  createdAt: string;
  reply?: { text: string; at: string };
  report?: ReviewReport;
  /** 후기를 쓰고 받은 맡김 포인트. 있으면 '포인트 지급 후기'로 표시한다 (표시광고법) */
  points?: number;
  /** 쓴 사람 (차단할 때 쓴다). 실제 서버는 계정 id, 시연은 번호 */
  authorId?: string;
  /** 쓴 사람 번호 끝 4자리 (다른 손님 번호는 앱에 오지 않아서 따로 받는다) */
  authorTail?: string;
};

/** 후기 쓴 사람 표시: "5678님" */
export const authorLabel = (r: Review) => `${r.authorTail || r.customerPhone.replace(/\D/g, '').slice(-4) || '손님'}님`;
/** 차단할 때 쓰는 쓴 사람 */
export const authorOf = (r: Review) => r.authorId || r.customerPhone;

/** 손님이 남의 후기를 신고하는 이유 */
export const CUSTOMER_REPORT_REASONS = ['욕설·비방·혐오 표현이 있어요', '음란하거나 불쾌한 내용이에요', '개인정보가 드러나 있어요', '광고·도배예요', '거짓 후기 같아요'] as const;

/** 내가 차단한 사람 */
export type BlockedUser = { id: string; label: string; at: string };

/** 후기 한 건에 주는 포인트 */
export const REVIEW_POINTS = 500;

/** 이 결제의 후기에 줄 포인트. 0원 작업(무료 점검 등)은 포인트를 주지 않는다. */
/** 한국 시간 기준 'YYYY-MM' */
const monthKr = (iso: string | Date) => new Date(new Date(iso).getTime() + 9 * 3600000).toISOString().slice(0, 7);
/**
 * 후기 포인트: 결제 금액이 있는 일에, 같은 가게는 한 달(한국 시간)에 한 번만.
 * mine 은 내가 쓴 후기들. 이번 달 그 가게에서 이미 포인트를 받았으면 0.
 */
export const reviewPointsFor = (total: number, at?: { shopId: string; mine: Pick<Review, 'shopId' | 'points' | 'createdAt'>[]; now?: Date }) => {
  if (total <= 0) return 0;
  if (at) {
    const m = monthKr(at.now ?? new Date());
    if (at.mine.some((r) => r.shopId === at.shopId && r.points && monthKr(r.createdAt) === m)) return 0;
  }
  return REVIEW_POINTS;
};
/** 후기 포인트 규칙 한 줄 */
export const REVIEW_POINT_RULE = `후기 포인트는 같은 가게에서 한 달에 한 번 드려요.`;

export const REVIEW_MAX = { reply: 300 } as const;

export const REPORT_REASONS = ['욕설·비방이 있어요', '우리 가게 일이 아니에요', '개인정보가 드러나 있어요', '광고·도배예요', '사실과 달라요'] as const;

/** 답글 예시. 사장님이 고쳐서 쓴다. */
export const REPLY_TEMPLATES = [
  '맡겨 주셔서 감사합니다. 다음에도 꼼꼼하게 해 드릴게요!',
  '좋게 봐 주셔서 감사해요. 또 오시면 더 신경 쓸게요.',
  '불편을 드려 죄송합니다. 말씀해 주신 부분은 바로 고치겠습니다.',
] as const;

/** 손님에게 보이는 후기 (맡김이 가린 것 빼고) */
export const visibleReviews = (all: Review[]) => all.filter((r) => r.report?.status !== 'hidden');

export function reviewSummary(all: Review[]) {
  const list = visibleReviews(all);
  const count = list.length;
  const avg = count ? list.reduce((a, r) => a + r.rating, 0) / count : 0;
  const dist = [5, 4, 3, 2, 1].map((n) => ({ n, count: list.filter((r) => r.rating === n).length }));
  const unreplied = list.filter((r) => !r.reply).length;
  return { count, avg, dist, unreplied, photos: list.filter((r) => r.photos.length).length };
}

/** 4.83 → "4.8" */
export const ratingText = (avg: number) => (Math.round(avg * 10) / 10).toFixed(1);
