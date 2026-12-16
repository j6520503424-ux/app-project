/**
 * 손님이 찍는 가게 QR 주소. 도메인을 사면 EXPO_PUBLIC_WEB_URL 로 바꾼다.
 * 이 주소의 웹 페이지(apps/web)가 앱 설치·가게 단골 연결을 맡는다.
 */
export const WEB_URL = (process.env.EXPO_PUBLIC_WEB_URL || 'https://matgim.kr').replace(/\/$/, '');
export const shopLink = (shopId: string) => `${WEB_URL}/s/${shopId}`;
