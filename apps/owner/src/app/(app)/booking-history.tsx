import { Card, colors as C, dateLabel, Field, industryOf, Note, Screen, useBiz, type Booking, type BookingStatus, ymd } from '@matgim/core';
import { router } from 'expo-router';
import { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import { BookingCard } from '@/features/booking-card';

type F = 'all' | 'upcoming' | 'done' | 'noshow' | 'cancelled';
const FILTERS: { v: F; label: string; has: (b: Booking) => boolean }[] = [
  { v: 'all', label: '전체', has: () => true },
  { v: 'upcoming', label: '앞으로', has: (b) => b.status === 'requested' || b.status === 'proposed' || b.status === 'confirmed' },
  { v: 'done', label: '도착·접수', has: (b) => b.status === 'done' },
  { v: 'noshow', label: '노쇼', has: (b) => b.status === 'noshow' },
  { v: 'cancelled', label: '취소·거절', has: (b) => b.status === 'cancelled' || b.status === 'declined' },
];

/** 예약 기록: 찾기(맡길 것·메뉴·번호 뒷자리), 상태별로 보기, 이번 달 숫자 */
export default function BookingHistory() {
  const { bookings, shop } = useBiz();
  const ind = industryOf(shop?.industry);
  const [f, setF] = useState<F>('all');
  const [q, setQ] = useState('');
  const month = ymd(new Date()).slice(0, 7);
  const ofMonth = bookings.filter((b) => b.date.startsWith(month));
  const n = (st: BookingStatus[]) => ofMonth.filter((b) => st.includes(b.status)).length;
  const settled = n(['done', 'noshow']);
  const rate = settled ? Math.round((n(['noshow']) / settled) * 100) : 0;

  const needle = q.replace(/\s|-/g, '');
  const list = bookings
    .filter(FILTERS.find((x) => x.v === f)!.has)
    .filter((b) => !needle || (b.item + b.service).replace(/\s/g, '').includes(needle) || b.customerPhone.endsWith(needle) || b.customerPhone.includes(needle))
    .sort((a, b) => (b.date + b.time).localeCompare(a.date + a.time));
  const groups = new Map<string, Booking[]>();
  for (const b of list) groups.set(b.date, [...(groups.get(b.date) ?? []), b]);

  return (
    <Screen title="예약 기록" onBack={() => router.back()}>
      <Card tone="soft">
        <Text style={s.cap}>이번 달</Text>
        <View style={s.stats}>
          <Stat n={ofMonth.filter((b) => b.status !== 'declined').length} label="예약" />
          <Stat n={n(['done'])} label="도착·접수" />
          <Stat n={n(['noshow'])} label={`노쇼${settled ? ` ${rate}%` : ''}`} />
          <Stat n={n(['cancelled', 'declined'])} label="취소·거절" />
        </View>
      </Card>
      <Field label="찾기" hideLabel value={q} onChangeText={setQ} placeholder={`${ind.itemLabel} · 메뉴 · 전화 뒷자리`} />
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={s.chips}>
        {FILTERS.map((x) => {
          const on = f === x.v;
          return (
            <Pressable key={x.v} onPress={() => setF(x.v)} style={[s.chip, on && s.chipOn]} accessibilityRole="button" accessibilityState={{ selected: on }}>
              <Text style={[s.chipT, on && s.chipTOn]}>
                {x.label} {bookings.filter(x.has).length}
              </Text>
            </Pressable>
          );
        })}
      </ScrollView>
      {list.length ? (
        [...groups].map(([d, bs]) => (
          <View key={d} style={s.group}>
            <Text style={s.date}>{dateLabel(d)}</Text>
            {bs.map((b) => (
              <BookingCard key={b.id} b={b} />
            ))}
          </View>
        ))
      ) : (
        <Note>{q ? '찾는 예약이 없어요.' : `${FILTERS.find((x) => x.v === f)!.label} 예약이 없어요.`}</Note>
      )}
    </Screen>
  );
}

function Stat({ n, label }: { n: number; label: string }) {
  return (
    <View style={s.stat}>
      <Text style={s.statN}>{n}</Text>
      <Text style={s.statL}>{label}</Text>
    </View>
  );
}

const s = StyleSheet.create({
  cap: { fontSize: 13, color: C.mut, fontWeight: '600' },
  stats: { flexDirection: 'row', marginTop: 6 },
  stat: { flex: 1, alignItems: 'center', gap: 2 },
  statN: { fontSize: 22, fontWeight: '800', color: C.ink },
  statL: { fontSize: 12, color: C.mut },
  chips: { gap: 8, paddingRight: 8 },
  chip: { minHeight: 38, paddingHorizontal: 12, borderRadius: 19, borderWidth: 1.5, borderColor: C.line, justifyContent: 'center' },
  chipOn: { backgroundColor: C.ink, borderColor: C.ink },
  chipT: { fontSize: 13, color: C.ink, fontWeight: '600' },
  chipTOn: { color: '#fff' },
  group: { gap: 10 },
  date: { fontSize: 15, fontWeight: '800', color: C.ink, marginTop: 6 },
});
