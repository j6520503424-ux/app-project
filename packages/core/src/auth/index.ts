import { createDemoAuth } from './demo';
import { createSupabase, createSupabaseAuth } from './supabase';
import type { AppRole, AuthService } from './types';

export * from './types';
export { DEMO_CODE } from './demo';

/**
 * 앱마다 한 번 만든다. EXPO_PUBLIC_SUPABASE_URL / EXPO_PUBLIC_SUPABASE_ANON_KEY가 없거나
 * EXPO_PUBLIC_AUTH_MODE=demo 이면 시연 모드(인증번호 123456). 문자 업체 연결 전까지 쓴다.
 * 시연 모드에서 skipLogin='1'(EXPO_PUBLIC_DEMO_SEED=1)이면 처음 열 때 로그인 없이 시연 계정으로 들어간다.
 */
export function createAuth(role: AppRole, env: { url?: string; anonKey?: string; mode?: string; skipLogin?: string }): AuthService {
  if (env.mode !== 'demo' && env.url && env.anonKey) return createSupabaseAuth(createSupabase(env.url, env.anonKey), role);
  return createDemoAuth(role, { skipLogin: env.skipLogin === '1' });
}
