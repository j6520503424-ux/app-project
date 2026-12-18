import { Linking, Alert, Platform } from 'react-native';

import { toast } from '@matgim/core';

export { toast, buzz } from '@matgim/core';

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
    toast((e as Error).message || '잠깐 문제가 생겼어요. 다시 시도해 주세요.', undefined, 'err');
    return false;
  }
}

/** 되돌리기 어려운 일 전에 한 번 묻는다. 웹은 window.confirm. */
export function confirmAsk(title: string, msg: string, ok = '확인'): Promise<boolean> {
  if (Platform.OS === 'web') return Promise.resolve(globalThis.confirm?.(`${title}\n${msg}`) ?? true);
  return new Promise((res) =>
    Alert.alert(title, msg, [
      { text: '아니요', style: 'cancel', onPress: () => res(false) },
      { text: ok, style: 'destructive', onPress: () => res(true) },
    ]),
  );
}

/** 가게에 전화: 전화 앱을 연다. 열 수 없는 기기(PC 웹 등)면 번호를 보여 준다. */
export function callShop(phone: string, shown: string) {
  const digits = phone.replace(/\D/g, '');
  if (!digits) return notify('가게에 전화', '가게 전화번호가 아직 없어요.');
  Linking.openURL(`tel:${digits}`).catch(() => notify('가게에 전화', shown));
}
