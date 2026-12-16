import AsyncStorage from '@react-native-async-storage/async-storage';

import { digitsOnly, isKrMobile } from '../phone';
import type { AppRole, AuthService, MatgimUser } from './types';

/** 서버 키가 없을 때 쓰는 시연용 로그인. 인증번호는 항상 123456. */
export const DEMO_CODE = '123456';

export function createDemoAuth(role: AppRole): AuthService {
  const KEY = `matgim-demo-user-${role}`;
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
    async signOut() {
      await set(null);
    },
  };
}
