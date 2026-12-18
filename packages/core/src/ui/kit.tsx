import { useState, type ReactNode } from 'react';
import { KeyboardAvoidingView, Platform, Pressable, RefreshControl, ScrollView, StyleSheet, Text, TextInput, useWindowDimensions, View, type TextInputProps, type TextStyle, type ViewStyle } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { C, R } from './theme';

/** PC 화면 기준 (웹에서 가로 1024px 이상). 왼쪽 메뉴 + 넓은 대시보드로 바뀐다. */
export const WIDE_MIN = 1024;
let wideOn = true;
/** 폰 화면만 쓰는 앱(손님 앱)은 꺼 둔다. */
export const setWideLayout = (on: boolean) => {
  wideOn = on;
};
export function useWide(): boolean {
  const { width } = useWindowDimensions();
  return wideOn && Platform.OS === 'web' && width >= WIDE_MIN;
}

/** 화면 틀: 위 제목줄 + 스크롤 본문 + 아래 고정 버튼 자리.
 *  PC에서는 가운데 760px 폭으로 모은다 (wide: 대시보드처럼 넓게 쓰는 화면). */
export function Screen(props: {
  title?: string;
  onBack?: () => void;
  right?: ReactNode;
  footer?: ReactNode;
  children: ReactNode;
  scroll?: boolean;
  tabs?: boolean;
  wide?: boolean;
  /** 아래로 당기면 새로 불러오기 */
  onRefresh?: () => Promise<unknown>;
}) {
  const pc = useWide();
  const [pulling, setPulling] = useState(false);
  const pull = props.onRefresh
    ? async () => {
        setPulling(true);
        try {
          // 너무 빨리 끝나면 돈 줄도 모르게 사라져서, 잠깐은 보여 준다
          await Promise.all([props.onRefresh!().catch(() => undefined), new Promise((r) => setTimeout(r, 500))]);
        } finally {
          setPulling(false);
        }
      }
    : undefined;
  const col = pc ? (props.wide ? k.colWide : k.col) : null;
  const body = props.scroll === false ? <View style={[k.body, k.flex, col, pc && k.bodyPc]}>{props.children}</View> : (
    <ScrollView
      contentContainerStyle={[k.body, col, pc && k.bodyPc]}
      keyboardShouldPersistTaps="handled"
      refreshControl={pull ? <RefreshControl refreshing={pulling} onRefresh={pull} tintColor={C.accText} colors={[C.acc]} /> : undefined}>
      {props.children}
    </ScrollView>
  );
  return (
    <SafeAreaView style={k.safe} edges={props.tabs ? ['top'] : ['top', 'bottom']}>
      <KeyboardAvoidingView style={k.flex} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        {props.title || props.onBack || props.right ? (
          <View style={[k.head, col, pc && k.headPc]}>
            {props.onBack ? (
              <Pressable onPress={props.onBack} accessibilityRole="button" accessibilityLabel="뒤로" hitSlop={10} style={k.back}>
                <Text style={k.backT}>‹</Text>
              </Pressable>
            ) : null}
            <Text style={[k.title, props.onBack ? k.titleSm : null]} accessibilityRole="header" numberOfLines={1}>
              {props.title}
            </Text>
            {props.right}
          </View>
        ) : null}
        {body}
        {props.footer ? (
          <View style={[k.foot, pc && k.footPc]}>
            <View style={[col, pc && k.footColPc, { gap: 8 }]}>{props.footer}</View>
          </View>
        ) : null}
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

// 웹 미리보기에서 브라우저 기본 포커스 테두리를 없앤다 (앱에서는 원래 없음).
const noOutline = Platform.OS === 'web' ? ({ outlineStyle: 'none' } as unknown as TextStyle) : null;

export function Field(
  props: TextInputProps & { label: string; hint?: string; error?: string; suffix?: string; big?: boolean; hideLabel?: boolean },
) {
  const { label, hint, error, suffix, big, style, hideLabel, ...rest } = props;
  return (
    <View style={k.field}>
      {hideLabel ? null : <Text style={k.label}>{label}</Text>}
      <View style={[k.inputWrap, error ? k.inputErr : null]}>
        <TextInput
          placeholderTextColor="#9a9da5"
          accessibilityLabel={label}
          style={[k.input, noOutline, big ? k.inputBig : null, style]}
          {...rest}
        />
        {suffix ? <Text style={k.suffix}>{suffix}</Text> : null}
      </View>
      {error ? <Text style={k.err}>{error}</Text> : hint ? <Text style={k.hint}>{hint}</Text> : null}
    </View>
  );
}

export function Chips<T extends string>(props: { options: { value: T; label: string }[]; value?: T; onChange: (v: T) => void; label?: string }) {
  return (
    <View style={k.field}>
      {props.label ? <Text style={k.label}>{props.label}</Text> : null}
      <View style={k.chips} accessibilityRole="radiogroup">
        {props.options.map((o) => {
          const on = o.value === props.value;
          return (
            <Pressable
              key={o.value}
              accessibilityRole="radio"
              accessibilityState={{ checked: on }}
              onPress={() => props.onChange(o.value)}
              style={[k.chip, on && k.chipOn]}>
              <Text style={[k.chipT, on && k.chipTOn]}>{o.label}</Text>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

export function Card(props: { children: ReactNode; style?: ViewStyle; tone?: 'plain' | 'soft' | 'acc' | 'dark'; onPress?: () => void; label?: string }) {
  const st = [k.card, props.tone === 'soft' && k.cardSoft, props.tone === 'acc' && k.cardAcc, props.tone === 'dark' && k.cardDark, props.style];
  if (props.onPress)
    return (
      <Pressable accessibilityRole="button" accessibilityLabel={props.label} onPress={props.onPress} style={({ pressed }) => [...st, pressed && { opacity: 0.85 }]}>
        {props.children}
      </Pressable>
    );
  return <View style={st}>{props.children}</View>;
}

export function H(props: { children: ReactNode; sub?: string }) {
  return (
    <View style={k.h}>
      <Text style={k.hT} accessibilityRole="header">
        {props.children}
      </Text>
      {props.sub ? <Text style={k.hSub}>{props.sub}</Text> : null}
    </View>
  );
}

export function Row(props: { k: string; v: string; strong?: boolean; tone?: 'mut' | 'acc' }) {
  return (
    <View style={k.row}>
      <Text style={[k.rowK, props.strong && k.rowStrong]}>{props.k}</Text>
      <Text style={[k.rowV, props.strong && k.rowStrong, props.tone === 'mut' && k.mut, props.tone === 'acc' && k.acc]}>{props.v}</Text>
    </View>
  );
}

export function Pill(props: { text: string; tone?: 'acc' | 'mut' | 'ok' | 'warn' | 'dark' }) {
  const t = props.tone ?? 'mut';
  return (
    <View style={[k.pill, k[`p_${t}`]]}>
      <Text style={[k.pillT, k[`pt_${t}`]]}>{props.text}</Text>
    </View>
  );
}

export function Note(props: { children: ReactNode; tone?: 'err' | 'mut' }) {
  return <Text style={props.tone === 'err' ? k.err : k.hint}>{props.children}</Text>;
}

export const kitStyles = StyleSheet.create({ gap: { gap: 12 }, flex: { flex: 1 } });

const k = StyleSheet.create({
  safe: { flex: 1, backgroundColor: C.bg },
  flex: { flex: 1 },
  head: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 20, paddingTop: 8, paddingBottom: 6, minHeight: 52 },
  back: { width: 36, height: 40, justifyContent: 'center', marginLeft: -6 },
  backT: { fontSize: 34, lineHeight: 38, color: C.ink },
  title: { flex: 1, fontSize: 24, fontWeight: '800', color: C.ink, letterSpacing: -0.5 },
  titleSm: { fontSize: 18 },
  body: { padding: 20, paddingTop: 8, gap: 14, paddingBottom: 32 },
  col: { width: '100%', maxWidth: 760, alignSelf: 'center' },
  colWide: { width: '100%', maxWidth: 1400, alignSelf: 'center' },
  bodyPc: { paddingHorizontal: 32, paddingBottom: 48 },
  headPc: { paddingHorizontal: 32, paddingTop: 24, paddingBottom: 10 },
  footPc: { paddingHorizontal: 0 },
  footColPc: { paddingHorizontal: 32 },
  foot: { paddingHorizontal: 20, paddingTop: 10, paddingBottom: 14, gap: 8, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: C.line, backgroundColor: C.bg },
  field: { gap: 6 },
  label: { fontSize: 14, fontWeight: '600', color: C.mut },
  inputWrap: { flexDirection: 'row', alignItems: 'center', borderWidth: 1.5, borderColor: C.line, borderRadius: R.btn, paddingHorizontal: 14, backgroundColor: C.bg },
  inputErr: { borderColor: C.danger },
  input: { flex: 1, minHeight: 52, fontSize: 17, color: C.ink, paddingVertical: 12 },
  inputBig: { fontSize: 22, fontWeight: '700' },
  suffix: { fontSize: 17, color: C.mut, marginLeft: 6 },
  hint: { fontSize: 13, color: C.mut, lineHeight: 19 },
  err: { fontSize: 13, color: C.danger, lineHeight: 19 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  chip: { paddingHorizontal: 14, minHeight: 42, justifyContent: 'center', borderRadius: 21, borderWidth: 1.5, borderColor: C.line, backgroundColor: C.bg },
  chipOn: { borderColor: C.accText, backgroundColor: C.accSoft },
  chipT: { fontSize: 15, color: C.ink },
  chipTOn: { color: C.accText, fontWeight: '700' },
  card: { borderRadius: R.card, borderWidth: 1, borderColor: C.line, padding: 16, gap: 8, backgroundColor: C.bg },
  cardSoft: { backgroundColor: C.soft, borderColor: C.soft },
  cardAcc: { backgroundColor: C.accSoft, borderColor: '#ffd8c2' },
  cardDark: { backgroundColor: C.ink, borderColor: C.ink },
  h: { marginTop: 10, gap: 2 },
  hT: { fontSize: 17, fontWeight: '800', color: C.ink },
  hSub: { fontSize: 13, color: C.mut },
  row: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline', gap: 12, paddingVertical: 3 },
  rowK: { fontSize: 15, color: C.mut, flexShrink: 1 },
  rowV: { fontSize: 15, color: C.ink, fontWeight: '600', textAlign: 'right', flexShrink: 1 },
  rowStrong: { fontSize: 17, fontWeight: '800', color: C.ink },
  mut: { color: C.mut, fontWeight: '400' },
  acc: { color: C.accText },
  pill: { alignSelf: 'flex-start', paddingHorizontal: 9, paddingVertical: 3, borderRadius: 999 },
  pillT: { fontSize: 12, fontWeight: '700' },
  p_acc: { backgroundColor: C.accSoft },
  pt_acc: { color: C.accText },
  p_mut: { backgroundColor: C.soft },
  pt_mut: { color: C.mut },
  p_ok: { backgroundColor: '#e7f6ec' },
  pt_ok: { color: '#1f7a3e' },
  p_warn: { backgroundColor: '#fff3d6' },
  pt_warn: { color: '#8a5a00' },
  p_dark: { backgroundColor: C.ink },
  pt_dark: { color: '#fff' },
});
