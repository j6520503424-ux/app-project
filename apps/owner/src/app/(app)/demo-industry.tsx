import Ionicons from '@expo/vector-icons/Ionicons';
import { colors as C, DEMO_KITS, INDUSTRIES, INDUSTRY_GROUPS, Note, Screen, useBiz, type IndustryId } from '@matgim/core';
import { router } from 'expo-router';
import { useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';

/** 시연판만: 다른 업종의 예시 가게로 바꿔 본다. 가게·맡은 일·예약·후기가 그 업종 예시로 새로 채워진다. */
export default function DemoIndustry() {
  const { shop, demoSwitch } = useBiz();
  const [busy, setBusy] = useState<IndustryId | null>(null);
  if (!shop || !demoSwitch) return null;

  const pick = async (id: IndustryId) => {
    if (busy) return;
    if (id === shop.industry) return router.back();
    setBusy(id);
    try {
      await demoSwitch(id);
      router.dismissTo('/');
    } finally {
      setBusy(null);
    }
  };

  return (
    <Screen title="시연 업종 바꾸기" onBack={() => router.back()}>
      <Note>업종을 고르면 그 업종의 예시 가게로 바뀌어요. 맡은 일·예약·후기·가격표가 새로 채워지고, 시연 중에 바꾼 내용은 지워져요.</Note>
      {INDUSTRY_GROUPS.map((g) => (
        <View key={g} style={{ gap: 8 }}>
          <Text style={s.gT}>{g}</Text>
          <View style={s.panel}>
            {INDUSTRIES.filter((i) => i.group === g).map((i, n, all) => {
              const on = i.id === shop.industry;
              return (
                <Pressable
                  key={i.id}
                  onPress={() => pick(i.id)}
                  disabled={!!busy}
                  style={({ pressed }) => [s.row, n < all.length - 1 && s.line, pressed && { backgroundColor: C.soft }]}
                  accessibilityRole="radio"
                  accessibilityState={{ checked: on, busy: busy === i.id }}
                  accessibilityLabel={`${i.name} · ${DEMO_KITS[i.id].name}`}
                >
                  <View style={{ flex: 1, gap: 2 }}>
                    <Text style={[s.name, on && { color: C.accText }]}>{i.name}</Text>
                    <Text style={s.shop} numberOfLines={1}>
                      {DEMO_KITS[i.id].name} · {DEMO_KITS[i.id].address.split(' ').slice(0, 2).join(' ')}
                    </Text>
                  </View>
                  {busy === i.id ? (
                    <ActivityIndicator color={C.accText} />
                  ) : on ? (
                    <Ionicons name="checkmark-circle" size={22} color={C.accText} />
                  ) : (
                    <Ionicons name="chevron-forward" size={16} color="#b4b6bc" />
                  )}
                </Pressable>
              );
            })}
          </View>
        </View>
      ))}
    </Screen>
  );
}

const s = StyleSheet.create({
  gT: { fontSize: 13, fontWeight: '700', color: C.mut, paddingHorizontal: 4 },
  panel: { backgroundColor: '#fff', borderRadius: 16, borderWidth: 1, borderColor: C.line, overflow: 'hidden' },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 16, paddingVertical: 13, minHeight: 56 },
  line: { borderBottomWidth: 1, borderBottomColor: C.line },
  name: { fontSize: 16, fontWeight: '700', color: C.ink },
  shop: { fontSize: 13, color: C.mut },
});
