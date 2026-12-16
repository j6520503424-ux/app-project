import { createDemoAuth } from './demo';
import { createSupabase, createSupabaseAuth } from './supabase';
import type { AppRole, AuthService } from './types';

export * from './types';
export { DEMO_CODE } from './demo';

/**
 * 앱마다 한 번 만든다. EXPO_PUBLIC_SUPABASE_URL / EXPO_PUBLIC_SUPABASE_ANON_KEY가 없으면 시연 모드.
 */
export function createAuth(role: AppRole, env: { url?: string; anonKey?: string }): AuthService {
  if (env.url && env.anonKey) return createSupabaseAuth(createSupabase(env.url, env.anonKey), role);
  return createDemoAuth(role);
}
