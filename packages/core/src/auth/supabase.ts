import 'react-native-url-polyfill/auto';

import AsyncStorage from '@react-native-async-storage/async-storage';
import { createClient, type SupabaseClient, type User } from '@supabase/supabase-js';
import * as Linking from 'expo-linking';
import * as WebBrowser from 'expo-web-browser';
import { Platform } from 'react-native';

import type { ConsentKey, Consents } from '../consent';
import { toE164 } from '../phone';
import type { AppRole, AuthResult, AuthService, MatgimUser } from './types';

export function createSupabase(url: string, anonKey: string): SupabaseClient {
  return createClient(url, anonKey, {
    auth: {
      storage: AsyncStorage,
      autoRefreshToken: true,
      persistSession: true,
      detectSessionInUrl: Platform.OS === 'web',
      flowType: 'pkce',
    },
  });
}

const toUser = (u: User | null | undefined): MatgimUser | null => {
  if (!u) return null;
  const p = u.app_metadata?.provider;
  return { id: u.id, phone: u.phone || undefined, provider: p === 'kakao' || p === 'apple' ? p : 'phone' };
};

/** Supabase 오류를 사람이 읽을 말로. */
const say = (e: { message?: string; code?: string; status?: number } | null): AuthResult => {
  if (!e) return { ok: true };
  const m = (e.message || '').toLowerCase();
  if (e.status === 429 || m.includes('rate')) return { ok: false, message: '잠시 뒤에 다시 시도해 주세요. 인증번호를 너무 자주 요청했어요.' };
  if (m.includes('expired')) return { ok: false, message: '인증번호 시간이 지났어요. 다시 받아 주세요.' };
  if (m.includes('invalid') || m.includes('token')) return { ok: false, message: '인증번호가 맞지 않아요.' };
  return { ok: false, message: '잠깐 문제가 생겼어요. 다시 시도해 주세요.' };
};

export function createSupabaseAuth(sb: SupabaseClient, role: AppRole): AuthService {
  /** 가입 동의 기록: 누가, 어느 앱에서, 무엇에, 언제 동의했는지 남긴다. */
  const saveConsents = async (userId: string, c: Consents) => {
    const rows = (Object.keys(c) as ConsentKey[]).map((key) => ({ user_id: userId, app: role, key, agreed: !!c[key] }));
    if (rows.length) await sb.from('consents').insert(rows);
  };

  return {
    demo: false,
    async getUser() {
      const { data } = await sb.auth.getSession();
      return toUser(data.session?.user);
    },
    onChange(cb) {
      const { data } = sb.auth.onAuthStateChange((_e, s) => cb(toUser(s?.user)));
      return () => data.subscription.unsubscribe();
    },
    async sendCode(phone, mode = 'signin') {
      if (mode === 'link') return say((await sb.auth.updateUser({ phone: toE164(phone) })).error);
      return say((await sb.auth.signInWithOtp({ phone: toE164(phone), options: { channel: 'sms' } })).error);
    },
    async verifyCode(phone, code, consents, mode = 'signin') {
      const { data, error } = await sb.auth.verifyOtp({ phone: toE164(phone), token: code, type: mode === 'link' ? 'phone_change' : 'sms' });
      if (error) return say(error);
      if (data.user) await saveConsents(data.user.id, consents);
      return { ok: true };
    },
    async signInWithKakao() {
      const redirectTo = Linking.createURL('auth/callback');
      const { data, error } = await sb.auth.signInWithOAuth({ provider: 'kakao', options: { redirectTo, skipBrowserRedirect: Platform.OS !== 'web' } });
      if (error || !data?.url) return say(error);
      if (Platform.OS === 'web') return { ok: true };
      const res = await WebBrowser.openAuthSessionAsync(data.url, redirectTo);
      if (res.type !== 'success') return { ok: false, message: '카카오 로그인을 취소했어요.' };
      const code = new URL(res.url).searchParams.get('code');
      if (!code) return { ok: false, message: '카카오 로그인에 실패했어요.' };
      return say((await sb.auth.exchangeCodeForSession(code)).error);
    },
    async signInWithApple(identityToken, nonce) {
      return say((await sb.auth.signInWithIdToken({ provider: 'apple', token: identityToken, nonce })).error);
    },
    async signOut() {
      await sb.auth.signOut();
    },
  };
}
