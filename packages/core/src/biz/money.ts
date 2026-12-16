/** 55000 → "55,000원" (기기마다 Intl 지원이 달라 직접 쉼표를 찍는다) */
export const commas = (n: number) => String(Math.round(n)).replace(/\B(?=(\d{3})+(?!\d))/g, ',');
export const won = (n: number) => `${commas(n)}원`;
/** "55,000" 같은 입력 → 55000 */
export const parseWon = (s: string) => Number(s.replace(/\D/g, '')) || 0;
export const pct = (r: number) => `${Math.round(r * 1000) / 10}%`;
