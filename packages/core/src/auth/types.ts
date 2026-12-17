import type { SupabaseClient } from '@supabase/supabase-js';

import type { Consents } from '../consent';

export type AppRole = 'customer' | 'owner';

export type MatgimUser = { id: string; phone?: string; provider: 'phone' | 'kakao' | 'apple' | 'demo' };

export type PhoneMode = 'signin' | 'link';

export type AuthResult = { ok: true } | { ok: false; message: string };

export interface AuthService {
  /** 실제 서버 없이 시연용으로 도는지. 인증번호는 123456. */
  readonly demo: boolean;
  /** 실제 서버에 붙었을 때의 Supabase 연결 (시연 모드면 없음). 앱 데이터 저장소가 같이 쓴다. */
  readonly client?: SupabaseClient;
  getUser(): Promise<MatgimUser | null>;
  onChange(cb: (u: MatgimUser | null) => void): () => void;
  /**
   * 문자로 6자리 인증번호를 보낸다. phone은 010-1234-5678 꼴도 된다.
   * mode 'link': 카카오·애플로 들어온 사람이 알림 받을 번호를 붙일 때.
   */
  sendCode(phone: string, mode?: PhoneMode): Promise<AuthResult>;
  verifyCode(phone: string, code: string, consents: Consents, mode?: PhoneMode): Promise<AuthResult>;
  signInWithKakao(): Promise<AuthResult>;
  /** iOS에서 애플 로그인으로 받은 identityToken. */
  signInWithApple(identityToken: string, nonce?: string): Promise<AuthResult>;
  signOut(): Promise<void>;
  /** 지금 탈퇴할 수 없는 이유 (남은 예약·진행 중인 일·처리 중인 환불·남은 정산). 없으면 null. */
  deleteBlock(): Promise<string | null>;
  /** 회원 탈퇴: 개인정보를 지우고 로그인 계정을 없앤 뒤 로그아웃한다. 되돌릴 수 없다. */
  deleteAccount(): Promise<AuthResult>;
  /** 혜택·이벤트 알림 동의 (가장 최근 기록). 기록이 없으면 agreed false. */
  marketing(): Promise<{ agreed: boolean; at?: string }>;
  /** 혜택·이벤트 알림 동의를 바꾼다. 지우지 않고 새 기록을 쌓는다. */
  setMarketing(agreed: boolean): Promise<AuthResult>;
}
