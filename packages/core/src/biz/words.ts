/**
 * 금칙어. 후기·답글에 이런 말이 있으면 올리지 않는다.
 * 서버(supabase/migrations/20261230000000_review_safety.sql 의 has_banned_words)도 같은 목록으로 다시 막는다.
 * 띄어쓰기·기호·숫자를 끼워 넣어도 걸린다. '시발점' 같은 보통 말은 빼고 본다.
 */
const BANNED = ['씨발', '씨바', '시발', 'ㅅㅂ', 'ㅆㅂ', '병신', 'ㅂㅅ', '개새끼', '개새기', '개색기', '좆', '지랄', '니미', '느금', '엠창', '썅', '미친년', '미친놈', '개년', '창녀', '걸레년'];

export function hasBannedWords(text: string): boolean {
  const t = (text || '').toLowerCase().replace(/시발점/g, '').replace(/[\s\p{P}\p{S}0-9]/gu, '');
  return BANNED.some((w) => t.includes(w));
}

export const BANNED_MESSAGE = '쓸 수 없는 말이 들어 있어요. 고쳐서 다시 올려 주세요.';

/** 받침에 맞는 조사: josa('차량', '을', '를') → '차량을', josa('가방', '은', '는') */
export function josa(word: string, withFinal: string, without: string): string {
  const c = word.trim().charCodeAt(word.trim().length - 1);
  const has = c >= 0xac00 && c <= 0xd7a3 ? (c - 0xac00) % 28 !== 0 : false;
  return word + (has ? withFinal : without);
}

/** 주소(링크)가 들어 있는지. 서버 public.has_link 와 같은 식 */
const LINK_RE = /(https?:|www\.|bit\.ly|han\.gl|t\.ly|[a-z0-9-]{2,}\s*\.\s*(com|net|org|kr|co|me|ly|io|app|xyz|site|link|to|gg|shop|store|info|biz|click|top|online|cc|vip|live|kim)([^a-z]|$))/i;
export const hasLink = (t: string | undefined | null) => LINK_RE.test(t ?? '');
