import { digitsOnly } from '../phone';

/** 사업자등록번호 형식 검사 (국세청 체크섬). 실제 휴·폐업 여부는 서버에서 국세청 조회로 다시 확인한다. */
export function isBizNo(v: string): boolean {
  const d = digitsOnly(v);
  if (d.length !== 10) return false;
  const n = d.split('').map(Number);
  const w = [1, 3, 7, 1, 3, 7, 1, 3, 5];
  let sum = 0;
  for (let i = 0; i < 9; i++) sum += n[i] * w[i];
  sum += Math.floor((n[8] * 5) / 10);
  return (10 - (sum % 10)) % 10 === n[9];
}

/** 1234567890 → 123-45-67890 */
export function formatBizNo(v: string): string {
  const d = digitsOnly(v).slice(0, 10);
  if (d.length <= 3) return d;
  if (d.length <= 5) return `${d.slice(0, 3)}-${d.slice(3)}`;
  return `${d.slice(0, 3)}-${d.slice(3, 5)}-${d.slice(5)}`;
}
