import Ionicons from '@expo/vector-icons/Ionicons';
import * as Haptics from 'expo-haptics';
import { useEffect, useRef, useState } from 'react';
import { Animated, Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

/**
 * 화면 아래에서 잠깐 떴다 사라지는 안내 (팝업창 대신).
 * ok: 해냈어요 · info: 알려 드려요 · err: 안 됐어요 · done: 다 됐어요 (가게 소식)
 * 누르면 닫히고, action 이 있으면 그 화면으로 간다.
 */
export type ToastTone = 'ok' | 'info' | 'err' | 'done';
type Toast = { id: number; title: string; msg?: string; tone: ToastTone; action?: { label: string; go: () => void } };

let seq = 0;
let listener: ((t: Toast) => void) | null = null;
const queue: Toast[] = [];

/** 진동: 폰에서만 (웹은 조용히 넘어간다) */
export function buzz(kind: 'tap' | 'ok' | 'warn' | 'err' = 'tap') {
  if (Platform.OS === 'web') return;
  try {
    if (kind === 'tap') void Haptics.selectionAsync();
    else void Haptics.notificationAsync(kind === 'ok' ? Haptics.NotificationFeedbackType.Success : kind === 'warn' ? Haptics.NotificationFeedbackType.Warning : Haptics.NotificationFeedbackType.Error);
  } catch {
    /* 진동이 없는 기기 */
  }
}

export function toast(title: string, msg?: string, tone: ToastTone = 'ok', action?: Toast['action']) {
  const t: Toast = { id: ++seq, title, msg, tone, action };
  buzz(tone === 'err' ? 'err' : tone === 'info' ? 'tap' : 'ok');
  if (listener) listener(t);
  else queue.push(t);
}

const ICON: Record<ToastTone, keyof typeof Ionicons.glyphMap> = { ok: 'checkmark-circle', info: 'information-circle', err: 'alert-circle', done: 'sparkles' };
const TINT: Record<ToastTone, string> = { ok: '#3ddc84', info: '#9ecbff', err: '#ff8a80', done: '#ffd166' };

/** 앱 맨 바깥에 한 번 둔다 */
export function ToastHost() {
  const [cur, setCur] = useState<Toast | null>(null);
  const waiting = useRef<Toast[]>([]);
  const [y] = useState(() => new Animated.Value(0));
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const insets = useSafeAreaInsets();

  const hide = () => {
    if (timer.current) clearTimeout(timer.current);
    Animated.timing(y, { toValue: 0, duration: 160, useNativeDriver: Platform.OS !== 'web' }).start(() => {
      const next = waiting.current.shift() ?? null;
      setCur(next);
    });
  };

  useEffect(() => {
    listener = (t) => {
      setCur((c) => {
        if (c) {
          waiting.current.push(t);
          return c;
        }
        return t;
      });
    };
    while (queue.length) listener(queue.shift()!);
    return () => {
      listener = null;
    };
  }, []);

  useEffect(() => {
    if (!cur) return;
    y.setValue(0);
    Animated.spring(y, { toValue: 1, useNativeDriver: Platform.OS !== 'web', speed: 18, bounciness: 6 }).start();
    const ms = cur.tone === 'err' ? 5200 : cur.action ? 6000 : cur.msg ? 3600 : 2400;
    timer.current = setTimeout(hide, ms);
    return () => {
      if (timer.current) clearTimeout(timer.current);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cur]);

  if (!cur) return null;
  const go = cur.action?.go;
  return (
    <View pointerEvents="box-none" style={[s.wrap, { bottom: Math.max(insets.bottom, 12) + 76 }]}>
      <Animated.View
        style={[
          s.card,
          { opacity: y, transform: [{ translateY: y.interpolate({ inputRange: [0, 1], outputRange: [24, 0] }) }] },
        ]}>
        <Pressable
          onPress={() => {
            hide();
            go?.();
          }}
          style={s.row}
          accessibilityRole={go ? 'button' : 'alert'}
          accessibilityLiveRegion="polite">
          <Ionicons name={ICON[cur.tone]} size={22} color={TINT[cur.tone]} />
          <View style={{ flex: 1, minWidth: 0 }}>
            <Text style={s.t} numberOfLines={2}>
              {cur.title}
            </Text>
            {cur.msg ? (
              <Text style={s.m} numberOfLines={3}>
                {cur.msg}
              </Text>
            ) : null}
          </View>
          {cur.action ? <Text style={s.act}>{cur.action.label}</Text> : null}
        </Pressable>
      </Animated.View>
    </View>
  );
}

const s = StyleSheet.create({
  wrap: { position: 'absolute', left: 0, right: 0, alignItems: 'center', paddingHorizontal: 14, zIndex: 50 },
  card: { width: '100%', maxWidth: 520, borderRadius: 16, backgroundColor: '#1d1f24', shadowColor: '#000', shadowOpacity: 0.22, shadowRadius: 18, shadowOffset: { width: 0, height: 8 }, elevation: 8 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 13, paddingHorizontal: 16 },
  t: { color: '#fff', fontSize: 15, fontWeight: '700' },
  m: { color: '#c9ccd2', fontSize: 13, marginTop: 2, lineHeight: 18 },
  act: { color: '#ff8a5c', fontSize: 14, fontWeight: '800', paddingLeft: 6 },
});
