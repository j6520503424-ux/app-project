import 'react-native-url-polyfill/auto';

import { storage as AsyncStorage } from '../storage';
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
    client: sb,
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
      // 웹(matgim.app/owner 등)은 지금 페이지로 돌아와 주소의 code 로 로그인을 마친다 (detectSessionInUrl)
      const redirectTo = Platform.OS === 'web' && globalThis.location ? globalThis.location.origin + globalThis.location.pathname : Linking.createURL('auth/callback');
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
    async marketing() {
      const { data: u } = await sb.auth.getUser();
      if (!u.user) return { agreed: false };
      const { data } = await sb.from('consents').select('agreed, agreed_at').eq('user_id', u.user.id).eq('app', role).eq('key', 'marketing').order('agreed_at', { ascending: false }).limit(1).maybeSingle();
      return data ? { agreed: !!data.agreed, at: data.agreed_at as string } : { agreed: false };
    },
    async setMarketing(agreed) {
      const { data: u } = await sb.auth.getUser();
      if (!u.user) return { ok: false, message: '다시 로그인해 주세요.' };
      const { error } = await sb.from('consents').insert({ user_id: u.user.id, app: role, key: 'marketing', agreed });
      return error ? { ok: false, message: '잠깐 문제가 생겼어요. 다시 시도해 주세요.' } : { ok: true };
    },
    async signOut() {
      await sb.auth.signOut();
    },
    async deleteBlock() {
      const { data, error } = await sb.rpc('my_delete_block');
      if (error) return '지금은 확인하지 못했어요. 잠시 뒤에 다시 해 주세요.';
      return (data as string | null) ?? null;
    },
    async deleteAccount() {
      const { error } = await sb.functions.invoke('account-delete', { body: {} });
      if (error) {
        // 서버가 돌려준 이유(남은 예약 등)를 그대로 보여 준다
        const body = await (error as { context?: Response }).context?.json?.().catch(() => null);
        const m = (body as { message?: string } | null)?.message;
        return { ok: false, message: m && /[가-힣]/.test(m) ? m : '탈퇴를 끝내지 못했어요. 잠시 뒤에 다시 해 주세요.' };
      }
      // 계정이 이미 없어졌으니 이 기기의 로그인만 지운다
      await sb.auth.signOut({ scope: 'local' });
      return { ok: true };
    },
  };
}
