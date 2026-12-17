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
