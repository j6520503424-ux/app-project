import { Btn, Card, colors as C, DAYS, isHHMM, Note, Screen, useBiz, type DayHours } from '@matgim/core';
import { router } from 'expo-router';
import { useState } from 'react';
import { Platform, Pressable, StyleSheet, Text, TextInput, View, type TextStyle } from 'react-native';

import { run, toast } from '@/features/notify';

const noOutline = Platform.OS === 'web' ? ({ outlineStyle: 'none' } as unknown as TextStyle) : null;

/** "930" → "09:30", "21" → "21:00" */
const tidy = (v: string) => {
  const d = v.replace(/\D/g, '').slice(0, 4);
  if (d.length <= 2) return d.length ? `${d.padStart(2, '0')}:00` : '';
  return `${d.slice(0, -2).padStart(2, '0')}:${d.slice(-2)}`;
};

export default function Hours() {
  const { profile, saveProfile } = useBiz();
  const [h, setH] = useState<DayHours[]>(profile.hours.map((x) => ({ ...x })));
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  const set = (i: number, p: Partial<DayHours>) => {
    setH(h.map((x, j) => (j === i ? { ...x, ...p } : x)));
    setErr('');
  };
  const save = async () => {
    const bad = h.findIndex((x) => !x.closed && (!isHHMM(x.open) || !isHHMM(x.close) || x.open >= x.close));
    if (bad >= 0) return setErr(`${DAYS[bad]}요일 시간을 확인해 주세요. 여는 시간이 닫는 시간보다 빨라야 해요.`);
    setBusy(true);
    const ok = await run(() => saveProfile({ hours: h }));
    setBusy(false);
    if (ok) {
      toast('영업시간을 저장했어요');
      router.back();
    }
  };
  return (
    <Screen title="영업시간" onBack={() => router.back()} footer={<Btn label="저장" onPress={save} busy={busy} />}>
      <Note>예약은 이 시간 안에서만 들어와요. 시간은 ‘0930’처럼 숫자만 넣어도 돼요.</Note>
      <Btn label="월요일 시간을 화~금에도 똑같이" kind="line" onPress={() => setH(h.map((x, i) => (i >= 1 && i <= 4 ? { ...h[0] } : x)))} />
      <Card>
        {h.map((x, i) => (
          <View key={DAYS[i]} style={s.row}>
            <Text style={[s.day, i >= 5 && { color: i === 6 ? C.danger : '#1c7ed6' }]}>{DAYS[i]}</Text>
            {x.closed ? (
              <Text style={s.closed}>쉬는 날</Text>
            ) : (
              <View style={s.times}>
                <TextInput accessibilityLabel={`${DAYS[i]}요일 여는 시간`} value={x.open} onChangeText={(v) => set(i, { open: v })} onBlur={() => set(i, { open: tidy(x.open) })} keyboardType="number-pad" maxLength={5} style={[s.input, noOutline]} placeholder="09:00" placeholderTextColor="#9a9da5" />
                <Text style={s.tilde}>~</Text>
                <TextInput accessibilityLabel={`${DAYS[i]}요일 닫는 시간`} value={x.close} onChangeText={(v) => set(i, { close: v })} onBlur={() => set(i, { close: tidy(x.close) })} keyboardType="number-pad" maxLength={5} style={[s.input, noOutline]} placeholder="09:00" placeholderTextColor="#9a9da5" />
              </View>
            )}
            <Pressable onPress={() => set(i, { closed: !x.closed })} style={[s.off, x.closed && s.offOn]} accessibilityRole="switch" accessibilityState={{ checked: x.closed }} accessibilityLabel={`${DAYS[i]}요일 쉬는 날`}>
              <Text style={[s.offT, x.closed && s.offTOn]}>휴무</Text>
            </Pressable>
          </View>
        ))}
      </Card>
      {err ? <Note tone="err">{err}</Note> : null}
    </Screen>
  );
}

const s = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 56 },
  day: { width: 22, fontSize: 16, fontWeight: '800', color: C.ink },
  closed: { flex: 1, fontSize: 15, color: C.mut },
  times: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 6 },
  input: { flex: 1, minWidth: 0, height: 46, borderRadius: 12, borderWidth: 1.5, borderColor: C.line, textAlign: 'center', fontSize: 16, color: C.ink },
  tilde: { fontSize: 16, color: C.mut },
  off: { minHeight: 40, paddingHorizontal: 12, borderRadius: 10, borderWidth: 1.5, borderColor: C.line, justifyContent: 'center' },
  offOn: { backgroundColor: C.ink, borderColor: C.ink },
  offT: { fontSize: 13, fontWeight: '700', color: C.mut },
  offTOn: { color: '#fff' },
});
