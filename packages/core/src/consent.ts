/**
 * 가입 동의 항목. 필수는 모두 체크해야 다음으로 갈 수 있다.
 * 마케팅 수신은 선택이고, 동의한 사람에게만 광고 문자·알림톡·푸시를 보낸다(정보통신망법).
 * 문구 본문(약관 원문)은 법률 검토 후 웹 주소로 연결한다.
 */
export type ConsentKey = 'age14' | 'terms' | 'privacy' | 'finance' | 'marketing';

export type ConsentItem = { key: ConsentKey; label: string; required: boolean; doc?: string };

export const CUSTOMER_CONSENTS: ConsentItem[] = [
  { key: 'age14', label: '만 14세 이상이에요', required: true },
  { key: 'terms', label: '맡김 이용약관', required: true, doc: 'terms' },
  { key: 'privacy', label: '개인정보 수집·이용 (전화번호, 맡긴 일의 사진·동의 기록)', required: true, doc: 'privacy' },
  { key: 'finance', label: '전자금융거래 이용약관', required: true, doc: 'finance' },
  { key: 'marketing', label: '혜택·이벤트 알림 받기 (문자, 알림톡, 푸시)', required: false, doc: 'marketing' },
];

export const OWNER_CONSENTS: ConsentItem[] = [
  { key: 'age14', label: '만 14세 이상이에요', required: true },
  { key: 'terms', label: '맡김 사장님 이용약관 (결제 수수료·등급 포함)', required: true, doc: 'owner-terms' },
  { key: 'privacy', label: '개인정보 수집·이용 (전화번호, 사업자·정산 정보)', required: true, doc: 'owner-privacy' },
  { key: 'finance', label: '전자금융거래 이용약관 (정산 지급대행)', required: true, doc: 'finance' },
  { key: 'marketing', label: '사장님 혜택·운영 소식 받기', required: false, doc: 'marketing' },
];

export type Consents = Partial<Record<ConsentKey, boolean>>;

export const requiredDone = (items: ConsentItem[], c: Consents) => items.every((i) => !i.required || c[i.key]);
