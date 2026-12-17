import AsyncStorage from '@react-native-async-storage/async-storage';

/**
 * 저장소 감싸개. 브라우저가 저장을 막는 곳(사생활 보호 모드, 미리보기 창)에서는
 * 앱이 멈추지 않도록 메모리에 대신 둔다. 이때는 창을 닫으면 사라진다.
 */
const mem = new Map<string, string>();

export const storage = {
  async getItem(key: string): Promise<string | null> {
    try {
      return await AsyncStorage.getItem(key);
    } catch {
      return mem.get(key) ?? null;
    }
  },
  async setItem(key: string, value: string): Promise<void> {
    try {
      await AsyncStorage.setItem(key, value);
    } catch {
      mem.set(key, value);
    }
  },
  /** 이름이 prefix 로 시작하는 저장 값을 모두 지운다 (시연 모드 탈퇴). */
  async removePrefix(prefix: string): Promise<void> {
    for (const k of [...mem.keys()]) if (k.startsWith(prefix)) mem.delete(k);
    try {
      const keys = (await AsyncStorage.getAllKeys()).filter((k) => k.startsWith(prefix));
      if (keys.length) await AsyncStorage.multiRemove(keys);
    } catch {
      // 저장소를 못 쓰는 곳이면 메모리만 비운다
    }
  },
  async removeItem(key: string): Promise<void> {
    try {
      await AsyncStorage.removeItem(key);
    } catch {
      mem.delete(key);
    }
  },
};
