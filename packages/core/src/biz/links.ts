/**
 * 손님이 찍는 가게 QR 주소. 도메인을 사면 EXPO_PUBLIC_WEB_URL 로 바꾼다.
 * 이 주소의 웹 페이지(apps/web)가 앱 설치·가게 단골 연결을 맡는다.
 */
export const WEB_URL = (process.env.EXPO_PUBLIC_WEB_URL || 'https://matgim.app').replace(/\/$/, '');
export const shopLink = (shopId: string) => `${WEB_URL}/s/${shopId}`;

/**
 * 약관·개인정보 처리방침·환불 규정이 올라간 사이트 (site/ 폴더를 넷리파이에 올린 주소).
 * 스토어에 적는 개인정보 처리방침 주소와 같아야 한다. 도메인을 정하면 EXPO_PUBLIC_SITE_URL 로 바꾼다.
 */
export const SITE_URL = (process.env.EXPO_PUBLIC_SITE_URL || WEB_URL).replace(/\/$/, '');

/** 앱 안 약관 화면 id → 사이트 원문 파일 */
export const SITE_DOCS: Record<string, string> = {
  terms: 'terms.html',
  'owner-terms': 'owner-terms.html',
  privacy: 'privacy-policy.html',
  'owner-privacy': 'privacy-policy.html',
  'privacy-policy': 'privacy-policy.html',
  refund: 'refund.html',
  location: 'location-terms.html',
};
export const siteDoc = (id: string) => (SITE_DOCS[id] ? `${SITE_URL}/${SITE_DOCS[id]}` : undefined);

/** 고객센터 (사이트 business.js 와 같은 번호) */
export const SUPPORT = { phone: '070-8983-9337' };
