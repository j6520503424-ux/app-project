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
  async removeItem(key: string): Promise<void> {
    try {
      await AsyncStorage.removeItem(key);
    } catch {
      mem.delete(key);
    }
  },
};
