/** 한국 휴대폰 번호 다루기: 화면 표시(010-1234-5678)와 서버 전송(+821012345678). */

export const digitsOnly = (s: string) => s.replace(/\D/g, '');

/** 입력 중인 번호를 010-1234-5678 꼴로 보여 준다. */
export function formatKrPhone(input: string): string {
  const d = digitsOnly(input).slice(0, 11);
  if (d.length < 4) return d;
  if (d.length < 8) return `${d.slice(0, 3)}-${d.slice(3)}`;
  return `${d.slice(0, 3)}-${d.slice(3, 7)}-${d.slice(7)}`;
}

/** 010·011·016·017·018·019로 시작하는 10~11자리 휴대폰 번호인지. */
export function isKrMobile(input: string): boolean {
  return /^01[016789]\d{7,8}$/.test(digitsOnly(input));
}

/** 서버(Supabase Auth)에 보낼 국제 표기. */
export function toE164(input: string): string {
  return `+82${digitsOnly(input).replace(/^0/, '')}`;
}

/** 가운데를 가린 표시용 번호: 010-****-5678 */
export function maskKrPhone(input: string): string {
  const f = formatKrPhone(input);
  return f.replace(/^(\d{3})-(\d{3,4})-/, (_, a, b) => `${a}-${'*'.repeat(b.length)}-`);
}

/** 가게 전화(유선·대표번호 포함): 02-123-4567, 031-123-4567, 1588-1234, 010-1234-5678 */
export function formatTel(input: string): string {
  const d = digitsOnly(input).slice(0, 11);
  if (/^1[5-9]/.test(d)) return d.length > 4 ? `${d.slice(0, 4)}-${d.slice(4, 8)}` : d;
  const a = d.startsWith('02') ? 2 : 3;
  if (d.length <= a) return d;
  const head = d.slice(0, a);
  const rest = d.slice(a);
  const mid = rest.length >= 8 ? 4 : 3;
  if (rest.length <= mid) return `${head}-${rest}`;
  return `${head}-${rest.slice(0, mid)}-${rest.slice(mid)}`;
}

export function isTel(input: string): boolean {
  const d = digitsOnly(input);
  return /^(02\d{7,8}|0[3-9]\d{8,9}|01[016789]\d{7,8}|1[5-9]\d{6})$/.test(d);
}
