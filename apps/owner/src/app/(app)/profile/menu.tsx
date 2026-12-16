import Ionicons from '@expo/vector-icons/Ionicons';
import { Btn, Card, colors as C, commas, Field, industryOf, MAX, Note, parseWon, Screen, useBiz, type MenuItem } from '@matgim/core';
import { router } from 'expo-router';
import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { run } from '@/features/notify';

const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
const blank = (): MenuItem => ({ id: uid(), name: '', price: 0, from: false, minutes: 0, note: '' });

export default function Menu() {
  const { profile, saveProfile, shop } = useBiz();
  const ind = industryOf(shop?.industry);
  const [items, setItems] = useState<MenuItem[]>(profile.menu.length ? profile.menu : []);
  const [errs, setErrs] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const set = (id: string, p: Partial<MenuItem>) => {
    setItems(items.map((m) => (m.id === id ? { ...m, ...p } : m)));
    if (errs[id]) setErrs({ ...errs, [id]: '' });
  };
  const move = (i: number, d: -1 | 1) => {
    const j = i + d;
    if (j < 0 || j >= items.length) return;
    const next = [...items];
    [next[i], next[j]] = [next[j], next[i]];
    setItems(next);
  };
  const example = () =>
    setItems([
      { ...blank(), name: ind.serviceHint, price: ind.priceHint, minutes: 60 },
      ...ind.addPresets.map((name) => ({ ...blank(), name })),
    ]);
  const save = async () => {
    const e: Record<string, string> = {};
    for (const m of items) {
      if (!m.name.trim()) e[m.id] = '작업 이름을 적어 주세요.';
      else if (m.price <= 0) e[m.id] = '금액을 적어 주세요. 정해지지 않았으면 최소 금액을 적고 ‘부터’를 켜 주세요.';
    }
    setErrs(e);
    if (Object.values(e).some(Boolean)) return;
    setBusy(true);
    const ok = await run(() => saveProfile({ menu: items.map((m) => ({ ...m, name: m.name.trim(), note: m.note.trim() })) }));
    setBusy(false);
    if (ok) router.back();
  };

  return (
    <Screen title="가격표" onBack={() => router.back()} footer={<Btn label={`저장 (${items.length}개)`} onPress={save} busy={busy} />}>
      <Note>손님은 이 가격표에서 작업을 골라 예약해요. 차 상태 등을 보고 정하는 금액은 ‘부터’를 켜 두면, 맡은 뒤 추가 작업 동의로 받아요.</Note>
      {items.length === 0 ? (
        <Card tone="soft">
          <Text style={s.empty}>아직 가격표가 없어요.</Text>
          <Btn label={`${ind.name} 예시로 채우기`} kind="line" onPress={example} />
        </Card>
      ) : null}
      {items.map((m, i) => (
        <Card key={m.id}>
          <View style={s.top}>
            <Text style={s.no}>{i + 1}</Text>
            <View style={s.tools}>
              <Tool icon="arrow-up" label="위로" onPress={() => move(i, -1)} />
              <Tool icon="arrow-down" label="아래로" onPress={() => move(i, 1)} />
              <Tool icon="trash-outline" label="빼기" onPress={() => setItems(items.filter((x) => x.id !== m.id))} />
            </View>
          </View>
          <Field label="작업 이름" value={m.name} onChangeText={(v) => set(m.id, { name: v.slice(0, 40) })} placeholder={`예: ${ind.serviceHint}`} />
          <View style={s.row}>
            <View style={{ flex: 1 }}>
              <Field
                label="금액"
                value={m.price ? commas(m.price) : ''}
                onChangeText={(v) => set(m.id, { price: parseWon(v) })}
                keyboardType="number-pad"
                suffix="원"
                placeholder={commas(ind.priceHint)}
              />
            </View>
            <View style={{ width: 110 }}>
              <Field
                label="걸리는 시간"
                value={m.minutes ? String(m.minutes) : ''}
                onChangeText={(v) => set(m.id, { minutes: Math.min(1440, Number(v.replace(/\D/g, '')) || 0) })}
                keyboardType="number-pad"
                suffix="분"
                placeholder="60"
              />
            </View>
          </View>
          <Pressable onPress={() => set(m.id, { from: !m.from })} style={s.from} accessibilityRole="switch" accessibilityState={{ checked: m.from }}>
            <View style={[s.box, m.from && s.boxOn]}>{m.from ? <Ionicons name="checkmark" size={16} color="#fff" /> : null}</View>
            <Text style={s.fromT}>‘부터’ 가격 · 보고 나서 금액이 정해져요</Text>
          </Pressable>
          <Field label="설명 (선택)" value={m.note} onChangeText={(v) => set(m.id, { note: v.slice(0, 40) })} placeholder="예: 중형 기준 · SUV 5,000원 추가" />
          {errs[m.id] ? <Note tone="err">{errs[m.id]}</Note> : null}
        </Card>
      ))}
      {items.length < MAX.menu ? <Btn label="+ 작업 추가" kind="line" onPress={() => setItems([...items, blank()])} /> : null}
    </Screen>
  );
}

function Tool({ icon, label, onPress }: { icon: keyof typeof Ionicons.glyphMap; label: string; onPress: () => void }) {
  return (
    <Pressable onPress={onPress} style={s.tool} accessibilityRole="button" accessibilityLabel={label} hitSlop={4}>
      <Ionicons name={icon} size={18} color={C.mut} />
    </Pressable>
  );
}

const s = StyleSheet.create({
  empty: { fontSize: 15, color: C.mut, textAlign: 'center', paddingVertical: 4 },
  top: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  no: { fontSize: 14, fontWeight: '800', color: C.accText },
  tools: { flexDirection: 'row', gap: 4 },
  tool: { width: 36, height: 36, borderRadius: 10, backgroundColor: C.soft, alignItems: 'center', justifyContent: 'center' },
  row: { flexDirection: 'row', gap: 8 },
  from: { flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 40 },
  box: { width: 22, height: 22, borderRadius: 6, borderWidth: 2, borderColor: '#c9cbd1', alignItems: 'center', justifyContent: 'center' },
  boxOn: { backgroundColor: C.accText, borderColor: C.accText },
  fromT: { fontSize: 14, color: C.ink },
});
