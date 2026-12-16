import { Btn, Card, Chips, colors as C, H, Note, Screen, useBiz, type BookingRules } from '@matgim/core';
import { router } from 'expo-router';
import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { run } from '@/features/notify';

export default function BookingSettings() {
  const { profile, saveProfile } = useBiz();
  const [r, setR] = useState<BookingRules>(profile.booking);
  const [busy, setBusy] = useState(false);
  const set = (p: Partial<BookingRules>) => setR({ ...r, ...p });
  return (
    <Screen
      title="예약 설정"
      onBack={() => router.back()}
      footer={
        <Btn
          label="저장"
          busy={busy}
          onPress={async () => {
            setBusy(true);
            const ok = await run(() => saveProfile({ booking: r }));
            setBusy(false);
            if (ok) router.back();
          }}
        />
      }>
      <H sub="바로 확정이면 손님이 기다리지 않아서 예약이 더 잘 들어와요.">예약 받는 방법</H>
      <Option on={!r.auto} title="제가 보고 수락할게요" body="예약이 오면 알림이 가요. 수락해야 확정돼요." onPress={() => set({ auto: false })} />
      <Option on={r.auto} title="빈 시간이면 바로 확정" body="영업시간 안 빈 시간에만 예약이 들어와요. 확정되면 알림이 가요." onPress={() => set({ auto: true })} />

      <H sub="손님이 고를 수 있는 시간 간격이에요.">시간 간격</H>
      <Chips options={[15, 30, 60].map((n) => ({ value: String(n), label: `${n}분` }))} value={String(r.slot)} onChange={(v) => set({ slot: Number(v) })} />

      <H sub="작업대·자리·직원 수만큼 받으면 돼요.">같은 시간에 받을 손님</H>
      <Chips options={[1, 2, 3, 4].map((n) => ({ value: String(n), label: `${n}명` }))} value={String(r.capacity)} onChange={(v) => set({ capacity: Number(v) })} />

      <H>며칠 뒤까지 받을까요?</H>
      <Chips options={[7, 14, 30].map((n) => ({ value: String(n), label: `${n}일` }))} value={String(r.days)} onChange={(v) => set({ days: Number(v) })} />
      <Note>예약 가능한 시간은 ‘가게 꾸미기 › 영업시간’을 따라가요.</Note>
    </Screen>
  );
}

function Option({ on, title, body, onPress }: { on: boolean; title: string; body: string; onPress: () => void }) {
  return (
    <Pressable onPress={onPress} accessibilityRole="radio" accessibilityState={{ checked: on }}>
      <Card style={on ? s.on : undefined}>
        <View style={s.row}>
          <View style={[s.radio, on && s.radioOn]}>{on ? <View style={s.dot} /> : null}</View>
          <View style={{ flex: 1, gap: 2 }}>
            <Text style={s.t}>{title}</Text>
            <Text style={s.b}>{body}</Text>
          </View>
        </View>
      </Card>
    </Pressable>
  );
}

const s = StyleSheet.create({
  on: { borderColor: C.accText, backgroundColor: C.accSoft },
  row: { flexDirection: 'row', gap: 12, alignItems: 'center' },
  radio: { width: 22, height: 22, borderRadius: 11, borderWidth: 2, borderColor: '#c9cbd1', alignItems: 'center', justifyContent: 'center' },
  radioOn: { borderColor: C.accText },
  dot: { width: 10, height: 10, borderRadius: 5, backgroundColor: C.accText },
  t: { fontSize: 16, fontWeight: '700', color: C.ink },
  b: { fontSize: 13, color: C.mut, lineHeight: 19 },
});
