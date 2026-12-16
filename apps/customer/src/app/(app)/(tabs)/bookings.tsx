import Ionicons from '@expo/vector-icons/Ionicons';
import { byTime, colors as C, dateLabel, Pill, Screen, useMarket, won, type Booking } from '@matgim/core';
import { router } from 'expo-router';
import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { MY_BOOKING } from '@/features/booking';
import { Empty, IND_ICON, Segment } from '@/features/parts';

const UPCOMING: Booking['status'][] = ['proposed', 'requested', 'confirmed'];

/** 예약: 다가오는 예약(시간 바꾸자는 제안 먼저) / 지난 예약 */
export default function Bookings() {
  const { bookings, shopOf } = useMarket();
  const [tab, setTab] = useState<'next' | 'past'>('next');
  const next = bookings
    .filter((b) => UPCOMING.includes(b.status))
    .sort((a, b) => Number(b.status === 'proposed') - Number(a.status === 'proposed') || byTime(a, b));
  const past = bookings.filter((b) => !UPCOMING.includes(b.status)).sort((a, b) => byTime(b, a));
  const list = tab === 'next' ? next : past;

  return (
    <Screen tabs>
      <Text style={s.h} accessibilityRole="header">
        예약
      </Text>
      <Segment
        items={[
          { value: 'next', label: `다가오는 예약 ${next.length}` },
          { value: 'past', label: `지난 예약 ${past.length}` },
        ]}
        value={tab}
        onChange={setTab}
      />
      {list.length ? (
        <View style={{ gap: 10 }}>
          {list.map((b) => {
            const m = shopOf(b.shopId);
            if (!m) return null;
            const lab = MY_BOOKING[b.status];
            const ask = b.status === 'proposed';
            return (
              <Pressable
                key={b.id}
                onPress={() => router.push({ pathname: '/booking/[id]', params: { id: b.id } })}
                style={({ pressed }) => [s.card, ask && s.cardAsk, pressed && { opacity: 0.9 }]}
                accessibilityRole="button"
                accessibilityLabel={`${m.shop.name} ${dateLabel(b.date)} ${b.time} ${lab.text}`}>
                <View style={s.icon}>
                  <Ionicons name={IND_ICON[m.shop.industry]} size={20} color={C.accText} />
                </View>
                <View style={{ flex: 1, minWidth: 0, gap: 3 }}>
                  <View style={s.top}>
                    <Text style={s.when}>
                      {dateLabel(b.date)} {b.time}
                    </Text>
                    <Pill text={lab.text} tone={lab.tone} />
                  </View>
                  <Text style={s.shop} numberOfLines={1}>
                    {m.shop.name}
                  </Text>
                  <Text style={s.meta} numberOfLines={1}>
                    {b.service} · {won(b.price)}
                    {b.from ? '부터' : ''}
                  </Text>
                  {ask && b.proposed ? (
                    <Text style={s.askT}>
                      사장님이 {dateLabel(b.proposed.date)} {b.proposed.time}은 어떠냐고 물어봤어요
                    </Text>
                  ) : null}
                </View>
              </Pressable>
            );
          })}
        </View>
      ) : (
        <Empty icon="calendar-outline" title={tab === 'next' ? '다가오는 예약이 없어요' : '지난 예약이 없어요'} sub={tab === 'next' ? '가게를 골라 원하는 시간에 예약해 보세요.' : undefined}>
          {tab === 'next' ? (
            <Pressable onPress={() => router.navigate('/find')} style={s.find} accessibilityRole="button">
              <Text style={s.findT}>가게 찾기</Text>
            </Pressable>
          ) : null}
        </Empty>
      )}
    </Screen>
  );
}

const s = StyleSheet.create({
  h: { fontSize: 26, fontWeight: '800', color: C.ink, letterSpacing: -0.5 },
  card: { flexDirection: 'row', gap: 12, borderWidth: 1, borderColor: C.line, borderRadius: 16, padding: 14 },
  cardAsk: { borderColor: C.acc, backgroundColor: C.accSoft },
  icon: { width: 40, height: 40, borderRadius: 12, backgroundColor: C.accSoft, alignItems: 'center', justifyContent: 'center' },
  top: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8, flexWrap: 'wrap' },
  when: { fontSize: 16, fontWeight: '800', color: C.ink },
  shop: { fontSize: 15, fontWeight: '700', color: C.ink },
  meta: { fontSize: 13, color: C.mut },
  askT: { fontSize: 13, fontWeight: '700', color: C.accText, marginTop: 2 },
  find: { marginTop: 10, backgroundColor: C.ink, borderRadius: 99, paddingHorizontal: 18, paddingVertical: 10 },
  findT: { color: '#fff', fontSize: 14, fontWeight: '700' },
});
