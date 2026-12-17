import Ionicons from '@expo/vector-icons/Ionicons';
import { colors as C, REGIONS, regionOf, Screen, useMarket } from '@matgim/core';
import { router } from 'expo-router';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { hereOf, turnOff, turnOn, useHere } from '@/features/here';
import { notify, run } from '@/features/notify';

/** 지역 고르기 (시·도). 맡김은 전국 서비스라 '전국'이 기본. */
export default function Region() {
  const { region, setRegion, shops } = useMarket();
  const H = useHere();
  const near = !!hereOf(H);
  const count = (r: string) => (r === '전국' ? shops.length : shops.filter((m) => regionOf(m.shop.address) === r).length);
  return (
    <Screen onBack={() => router.back()} title="지역">
      <Pressable
        onPress={() =>
          run(async () => {
            if (H.on) return turnOff();
            const msg = await turnOn();
            if (msg) notify(msg);
            else router.back();
          })
        }
        style={[s.near, near && s.on]}
        accessibilityRole="switch"
        accessibilityState={{ checked: H.on }}>
        <Ionicons name={H.on ? 'navigate' : 'navigate-outline'} size={20} color={C.accText} />
        <View style={{ flex: 1 }}>
          <Text style={[s.t, near && s.tOn]}>내 위치로 찾기</Text>
          <Text style={s.sub}>{H.on ? '켜져 있어요. 누르면 꺼요.' : '가까운 가게부터 거리와 함께 보여 드려요. 위치는 폰 안에서만 써요.'}</Text>
        </View>
      </Pressable>
      <Text style={s.sub}>{H.on ? '내 위치를 켜 두면 지역 대신 거리로 찾아요. 지역을 고르면 내 위치는 꺼져요.' : '또는 지역을 골라 주세요.'}</Text>
      <View style={s.grid} accessibilityRole="radiogroup">
        {REGIONS.map((r) => {
          const on = !H.on && r === region;
          const n = count(r);
          return (
            <Pressable
              key={r}
              onPress={() =>
                run(async () => {
                  if (H.on) turnOff();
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
  near: { flexDirection: 'row', alignItems: 'center', gap: 12, borderWidth: 1, borderColor: C.line, borderRadius: 14, padding: 14 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  cell: { width: '31.8%', flexDirection: 'row', alignItems: 'center', gap: 4, borderWidth: 1, borderColor: C.line, borderRadius: 12, paddingHorizontal: 12, height: 48 },
  on: { borderColor: C.acc, backgroundColor: C.accSoft },
  t: { flex: 1, fontSize: 15, fontWeight: '600', color: C.ink },
  tOn: { color: C.accText, fontWeight: '800' },
  n: { fontSize: 12, color: C.mut },
});
