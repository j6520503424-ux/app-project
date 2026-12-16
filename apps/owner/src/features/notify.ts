import { Alert, Platform } from 'react-native';

/** 웹에서는 Alert가 뜨지 않아 window.alert로 대신한다. */
export function notify(title: string, msg?: string) {
  if (Platform.OS === 'web') globalThis.alert?.(msg ? `${title}\n${msg}` : title);
  else Alert.alert(title, msg);
}

export async function run(fn: () => Promise<unknown>) {
  try {
    await fn();
    return true;
  } catch (e) {
    notify((e as Error).message || '잠깐 문제가 생겼어요. 다시 시도해 주세요.');
    return false;
  }
}
