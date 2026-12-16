import { colors as C, commas, REVIEW_POINTS, Screen, useMarket } from '@matgim/core';
import { router } from 'expo-router';
import { StyleSheet, Text, View } from 'react-native';

import { Empty } from '@/features/parts';

const day = (iso: string) => {
  const d = new Date(iso);
  return `${d.getMonth() + 1}.${d.getDate()}`;
};

/** 포인트: 가진 포인트와 쌓이고 쓴 내역 */
export default function Points() {
  const { points, pointLog } = useMarket();
  return (
    <Screen onBack={() => router.back()} title="포인트">
      <View style={s.card}>
        <Text style={s.k}>가진 포인트</Text>
        <Text style={s.v}>{commas(points)}P</Text>
        <Text style={s.sub}>결제할 때 1P = 1원으로 써요. 후기를 쓰면 {commas(REVIEW_POINTS)}P씩 쌓여요.</Text>
      </View>
      <Text style={s.sec}>내역</Text>
      {pointLog.length === 0 ? (
        <Empty icon="gift-outline" title="아직 내역이 없어요" />
      ) : (
        <View>
          {pointLog.map((p, i) => (
            <View key={p.at + i} style={[s.row, i > 0 && s.rowLine]}>
              <Text style={s.d}>{day(p.at)}</Text>
              <Text style={s.t} numberOfLines={2}>
                {p.text}
              </Text>
              <Text style={[s.a, p.amount < 0 && { color: C.mut }]}>
                {p.amount > 0 ? '+' : ''}
                {commas(p.amount)}P
              </Text>
            </View>
          ))}
        </View>
      )}
    </Screen>
  );
}

const s = StyleSheet.create({
  card: { backgroundColor: C.ink, borderRadius: 18, padding: 18, gap: 4 },
  k: { fontSize: 14, color: '#c9cbd0', fontWeight: '600' },
  v: { fontSize: 32, color: '#fff', fontWeight: '800', letterSpacing: -0.5 },
  sub: { fontSize: 13, color: '#c9cbd0', lineHeight: 19, marginTop: 4 },
  sec: { fontSize: 16, fontWeight: '800', color: C.ink },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 14 },
  rowLine: { borderTopWidth: 1, borderTopColor: C.line },
  d: { width: 40, fontSize: 13, color: C.mut },
  t: { flex: 1, fontSize: 15, color: C.ink },
  a: { fontSize: 15, fontWeight: '800', color: C.accText },
});
