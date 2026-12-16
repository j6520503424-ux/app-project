import Ionicons from '@expo/vector-icons/Ionicons';
import { colors as C, REGIONS, regionOf, Screen, useMarket } from '@matgim/core';
import { router } from 'expo-router';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { run } from '@/features/notify';

/** 지역 고르기 (시·도). 맡김은 전국 서비스라 '전국'이 기본. */
export default function Region() {
  const { region, setRegion, shops } = useMarket();
  const count = (r: string) => (r === '전국' ? shops.length : shops.filter((m) => regionOf(m.shop.address) === r).length);
  return (
    <Screen onBack={() => router.back()} title="지역">
      <Text style={s.sub}>고른 지역의 맡김 가게를 먼저 보여 드려요.</Text>
      <View style={s.grid} accessibilityRole="radiogroup">
        {REGIONS.map((r) => {
          const on = r === region;
          const n = count(r);
          return (
            <Pressable
              key={r}
              onPress={() =>
                run(async () => {
                  await setRegion(r);
                  router.back();
                })
              }
              style={[s.cell, on && s.on]}
              accessibilityRole="radio"
              accessibilityState={{ checked: on }}
              accessibilityLabel={`${r} 가게 ${n}곳`}>
              {on ? <Ionicons name="checkmark-circle" size={16} color={C.accText} /> : null}
              <Text style={[s.t, on && s.tOn]}>{r}</Text>
              <Text style={s.n}>{n}</Text>
            </Pressable>
          );
        })}
      </View>
      <Text style={s.sub}>숫자는 시연판의 예시 가게 수예요.</Text>
    </Screen>
  );
}

const s = StyleSheet.create({
  sub: { fontSize: 13, color: C.mut },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  cell: { width: '31.8%', flexDirection: 'row', alignItems: 'center', gap: 4, borderWidth: 1, borderColor: C.line, borderRadius: 12, paddingHorizontal: 12, height: 48 },
  on: { borderColor: C.acc, backgroundColor: C.accSoft },
  t: { flex: 1, fontSize: 15, fontWeight: '600', color: C.ink },
  tOn: { color: C.accText, fontWeight: '800' },
  n: { fontSize: 12, color: C.mut },
});
