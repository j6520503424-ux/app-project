import type { ReactNode } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, View, type ViewStyle } from 'react-native';

import { C, R } from './theme';

export function Btn(props: {
  label: string;
  onPress: () => void;
  kind?: 'primary' | 'kakao' | 'line' | 'ghost';
  disabled?: boolean;
  busy?: boolean;
  icon?: ReactNode;
  style?: ViewStyle;
}) {
  const k = props.kind ?? 'primary';
  const off = props.disabled || props.busy;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ disabled: !!off, busy: !!props.busy }}
      disabled={off}
      onPress={props.onPress}
      style={({ pressed }) => [s.btn, s[k], off && s.off, pressed && !off && s.pressed, props.style]}>
      {props.busy ? (
        <ActivityIndicator color={k === 'primary' ? '#fff' : C.ink} />
      ) : (
        <View style={s.row}>
          {props.icon}
          <Text style={[s.label, k === 'primary' ? s.lp : k === 'kakao' ? s.lk : s.ll]}>{props.label}</Text>
        </View>
      )}
    </Pressable>
  );
}

export function Check(props: { on: boolean; label: string; onToggle: () => void; tag?: string; strong?: boolean; onOpen?: () => void }) {
  return (
    <View style={s.crow}>
      <Pressable
        accessibilityRole="checkbox"
        accessibilityState={{ checked: props.on }}
        accessibilityLabel={`${props.tag ? props.tag + ' ' : ''}${props.label}`}
        onPress={props.onToggle}
        hitSlop={6}
        style={s.cpress}>
        <View style={[s.box, props.on && s.boxOn]}>{props.on ? <Text style={s.tick}>✓</Text> : null}</View>
        <Text style={[s.ctext, props.strong && s.cstrong]}>
          {props.tag ? <Text style={props.tag === '필수' ? s.req : s.opt}>{props.tag} </Text> : null}
          {props.label}
        </Text>
      </Pressable>
      {props.onOpen ? (
        <Pressable accessibilityRole="link" accessibilityLabel={`${props.label} 보기`} onPress={props.onOpen} hitSlop={10} style={s.more}>
          <Text style={s.moreT}>보기</Text>
        </Pressable>
      ) : null}
    </View>
  );
}

export function DemoBadge({ text }: { text: string }) {
  return (
    <View style={s.demo} accessibilityRole="text">
      <Text style={s.demoT}>{text}</Text>
    </View>
  );
}

const s = StyleSheet.create({
  btn: { minHeight: 54, borderRadius: R.btn, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 18 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  primary: { backgroundColor: C.accText },
  kakao: { backgroundColor: C.kakao },
  line: { backgroundColor: C.bg, borderWidth: 1, borderColor: C.line },
  ghost: { backgroundColor: 'transparent' },
  off: { opacity: 0.4 },
  pressed: { opacity: 0.85 },
  label: { fontSize: 17, fontWeight: '700' },
  lp: { color: '#fff' },
  lk: { color: C.kakaoInk },
  ll: { color: C.ink },
  crow: { flexDirection: 'row', alignItems: 'center', minHeight: 44 },
  cpress: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 8 },
  box: { width: 22, height: 22, borderRadius: 6, borderWidth: 1.5, borderColor: '#c4c6cc', alignItems: 'center', justifyContent: 'center' },
  boxOn: { backgroundColor: C.accText, borderColor: C.accText },
  tick: { color: '#fff', fontSize: 14, fontWeight: '800', lineHeight: 16 },
  ctext: { flex: 1, fontSize: 15, color: C.ink, lineHeight: 21 },
  cstrong: { fontWeight: '700', fontSize: 16 },
  req: { color: C.accText, fontWeight: '700' },
  opt: { color: C.mut, fontWeight: '700' },
  more: { paddingLeft: 10, minHeight: 44, justifyContent: 'center' },
  moreT: { color: C.mut, fontSize: 14, textDecorationLine: 'underline' },
  demo: { alignSelf: 'flex-start', backgroundColor: C.accSoft, borderRadius: 99, paddingHorizontal: 10, paddingVertical: 4 },
  demoT: { color: C.accText, fontSize: 13, fontWeight: '700' },
});
