import { storage as AsyncStorage } from '../storage';

import { digitsOnly, isKrMobile } from '../phone';
import type { AppRole, AuthService, MatgimUser } from './types';

/** 서버 키가 없을 때 쓰는 시연용 로그인. 인증번호는 항상 123456. */
export const DEMO_CODE = '123456';

export const DEMO_PHONE = '01012345678';

/** skipLogin: 처음 열 때 로그인 없이 시연 계정으로 들어간다. 로그아웃하면 다시 로그인 화면. */
export function createDemoAuth(role: AppRole, opts: { skipLogin?: boolean } = {}): AuthService {
  // 건너뛰기 시연판은 예전에 로그인해 둔 기록과 섞이지 않게 따로 저장한다.
  const KEY = `matgim-demo-user-${role}${opts.skipLogin ? '-seed' : ''}`;
  let user: MatgimUser | null = null;
  let loaded = false;
  const subs = new Set<(u: MatgimUser | null) => void>();
  const set = async (u: MatgimUser | null) => {
    user = u;
    if (u) await AsyncStorage.setItem(KEY, JSON.stringify(u));
    else await AsyncStorage.removeItem(KEY);
    subs.forEach((cb) => cb(u));
  };
  const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));
  return {
    demo: true,
    async getUser() {
      if (!loaded) {
        loaded = true;
        const raw = await AsyncStorage.getItem(KEY);
        user = raw ? (JSON.parse(raw) as MatgimUser) : null;
        if (!user && opts.skipLogin) await set({ id: `demo-${DEMO_PHONE}`, provider: 'demo', phone: DEMO_PHONE });
      }
      return user;
    },
    onChange(cb) {
      subs.add(cb);
      return () => subs.delete(cb);
    },
    async sendCode(phone) {
      await wait(400);
      return isKrMobile(phone) ? { ok: true } : { ok: false, message: '휴대폰 번호를 다시 확인해 주세요.' };
    },
    async verifyCode(phone, code, _consents, mode) {
      await wait(400);
      if (code !== DEMO_CODE) return { ok: false, message: '인증번호가 맞지 않아요. 시연에서는 123456이에요.' };
      const base = mode === 'link' && user ? user : { id: `demo-${digitsOnly(phone)}`, provider: 'demo' as const };
      await set({ ...base, phone: digitsOnly(phone) });
      return { ok: true };
    },
    async signInWithKakao() {
      await wait(300);
      await set({ id: 'demo-kakao', provider: 'kakao' });
      return { ok: true };
    },
    async signInWithApple() {
      await set({ id: 'demo-apple', provider: 'apple' });
      return { ok: true };
    },
    async marketing() {
      const raw = await AsyncStorage.getItem(`${KEY}-marketing`);
      return raw ? (JSON.parse(raw) as { agreed: boolean; at?: string }) : { agreed: false };
    },
    async setMarketing(agreed) {
      await AsyncStorage.setItem(`${KEY}-marketing`, JSON.stringify({ agreed, at: new Date().toISOString() }));
      return { ok: true };
    },
    async signOut() {
      await set(null);
    },
    async deleteBlock() {
      return null;
    },
    async deleteAccount() {
      await wait(400);
      // 이 기기에 저장된 시연 기록을 지운다
      await AsyncStorage.removePrefix(role === 'owner' ? 'matgim-biz' : 'matgim-market');
      await set(null);
      return { ok: true };
    },
  };
}
