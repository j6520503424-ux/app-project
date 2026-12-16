import { colors as C } from '@matgim/core';
import { StyleSheet, Text, View } from 'react-native';

const NAMES = ['업종', '가게 정보', '사업자·정산'];

export function Steps({ now }: { now: number }) {
  return (
    <View style={s.row} accessibilityLabel={`${NAMES.length}단계 중 ${now + 1}단계, ${NAMES[now]}`}>
      {NAMES.map((n, i) => (
        <View key={n} style={s.item}>
          <View style={[s.bar, i <= now && s.on]} />
          <Text style={[s.t, i === now && s.tOn]}>{n}</Text>
        </View>
      ))}
    </View>
  );
}

const s = StyleSheet.create({
  row: { flexDirection: 'row', gap: 6 },
  item: { flex: 1, gap: 6 },
  bar: { height: 4, borderRadius: 2, backgroundColor: C.line },
  on: { backgroundColor: C.accText },
  t: { fontSize: 12, color: C.mut },
  tOn: { color: C.accText, fontWeight: '700' },
});
