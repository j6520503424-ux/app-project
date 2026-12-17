import { openSiteDoc, storage, type LatLng } from '@matgim/core';
import * as Location from 'expo-location';
import { useEffect, useSyncExternalStore } from 'react';
import { Alert, Platform } from 'react-native';

/**
 * 손님 '내 주변'. 위치는 이 폰 메모리에만 두고 서버로 보내거나 저장하지 않는다 (위치기반서비스 이용약관 3조).
 * 폰에 남기는 것은 켜 둠 여부 · 반경 · 동의한 시각뿐이다.
 */
export type HereState = {
  on: boolean;
  here?: LatLng;
  status: 'off' | 'finding' | 'ok' | 'denied' | 'error';
  /** km. 0이면 거리 제한 없이 가까운 순 */
  radius: number;
  consentAt?: string;
};

export const RADII = [3, 5, 10, 20, 0] as const;
const KEY = 'matgim-near';
let state: HereState = { on: false, status: 'off', radius: 10 };
const subs = new Set<() => void>();
const emit = (p: Partial<HereState>) => {
  state = { ...state, ...p };
  subs.forEach((f) => f());
};
const save = () => storage.setItem(KEY, JSON.stringify({ on: state.on, radius: state.radius, consentAt: state.consentAt })).catch(() => {});

let booted = false;
async function boot() {
  if (booted) return;
  booted = true;
  try {
    const raw = await storage.getItem(KEY);
    const v = raw ? (JSON.parse(raw) as Partial<HereState>) : {};
    emit({ radius: RADII.includes(v.radius as (typeof RADII)[number]) ? (v.radius as number) : 10, consentAt: v.consentAt });
    // 지난번에 켜 두었고 권한이 그대로면 조용히 다시 찾는다 (묻지 않는다)
    if (v.on && v.consentAt) {
      const p = await Location.getForegroundPermissionsAsync();
      if (p.granted) await read();
    }
  } catch {
    /* 저장값이 깨졌으면 꺼진 채로 */
  }
}

async function read() {
  emit({ on: true, status: 'finding' });
  try {
    const last = Platform.OS === 'web' ? null : await Location.getLastKnownPositionAsync({ maxAge: 5 * 60000 });
    if (last) emit({ here: { lat: last.coords.latitude, lng: last.coords.longitude }, status: 'ok' });
    const cur = await Promise.race([
      Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced }),
      new Promise<null>((r) => setTimeout(() => r(null), 12000)),
    ]);
    if (cur) emit({ here: { lat: cur.coords.latitude, lng: cur.coords.longitude }, status: 'ok' });
    else if (!state.here) emit({ status: 'error' });
  } catch {
    if (!state.here) emit({ status: 'error' });
  }
  void save();
}

const CONSENT = '가까운 가게를 찾으려고 지금 위치를 써요.\n\n위치는 이 폰 안에서 거리 계산에만 쓰고, 맡김 서버로 보내거나 저장하지 않아요. 언제든 끌 수 있어요.';

function askConsent(): Promise<boolean> {
  if (Platform.OS === 'web') return Promise.resolve(globalThis.confirm?.(`위치기반서비스 이용 동의\n\n${CONSENT}\n\n(약관: 위치기반서비스 이용약관)`) ?? false);
  return new Promise((res) =>
    Alert.alert('위치기반서비스 이용 동의', CONSENT, [
      { text: '약관 보기', onPress: () => { openSiteDoc('location'); res(false); } },
      { text: '취소', style: 'cancel', onPress: () => res(false) },
      { text: '동의하고 켜기', onPress: () => res(true) },
    ]),
  );
}

/** '내 주변' 켜기: 처음이면 약관 동의 → 폰 위치 권한 → 위치 읽기 */
export async function turnOn(): Promise<string | null> {
  if (!state.consentAt) {
    if (!(await askConsent())) return null;
    emit({ consentAt: new Date().toISOString() });
    void save();
  }
  const p = await Location.requestForegroundPermissionsAsync();
  if (!p.granted) {
    emit({ on: false, status: 'denied' });
    void save();
    return Platform.OS === 'web'
      ? '브라우저에서 위치 권한을 허용해 주세요. 지역을 직접 골라도 돼요.'
      : '폰 설정에서 맡김의 위치 권한을 켜 주세요. 지역을 직접 골라도 돼요.';
  }
  await read();
  return state.status === 'error' ? '지금 위치를 찾지 못했어요. 잠시 뒤에 다시 눌러 주세요.' : null;
}

/** '내 주변' 끄기: 폰 메모리의 위치도 지운다 */
export function turnOff() {
  emit({ on: false, here: undefined, status: 'off' });
  void save();
}

export const refresh = () => (state.on ? read() : Promise.resolve());

export function setRadius(radius: number) {
  emit({ radius });
  void save();
}

/** 지금 쓸 수 있는 위치 (켜져 있고 찾았을 때만) */
export const hereOf = (s: HereState) => (s.on && s.here ? s.here : undefined);

export function useHere() {
  useEffect(() => {
    void boot();
  }, []);
  return useSyncExternalStore(
    (f) => {
      subs.add(f);
      return () => subs.delete(f);
    },
    () => state,
    () => state,
  );
}
