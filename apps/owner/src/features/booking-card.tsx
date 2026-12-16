import { BOOKING_LABEL, Card, colors as C, dateLabel, maskKrPhone, Pill, priceText, type Booking } from '@matgim/core';
import { router } from 'expo-router';
import { StyleSheet, Text, View } from 'react-native';

export function BookingCard({ b, showDate, children }: { b: Booking; showDate?: boolean; children?: React.ReactNode }) {
  const l = BOOKING_LABEL[b.status];
  return (
    <Card onPress={() => router.push({ pathname: '/booking/[id]', params: { id: b.id } })} label={`${b.time} ${b.item} ${b.service} ${l.text}`}>
      <View style={s.top}>
        <Text style={s.time}>
          {showDate ? `${dateLabel(b.date, true)} ` : ''}
          {b.time}
        </Text>
        <Pill text={l.text} tone={l.tone} />
      </View>
      <Text style={s.item} numberOfLines={1}>
        {b.item}
      </Text>
      <Text style={s.svc} numberOfLines={1}>
        {b.service} · {priceText(b)} · {maskKrPhone(b.customerPhone)}
      </Text>
      {b.request ? (
        <Text style={s.req} numberOfLines={2}>
          “{b.request}”
        </Text>
      ) : null}
      {b.status === 'proposed' && b.proposed ? <Text style={s.prop}>{dateLabel(b.proposed.date, true)} {b.proposed.time}로 바꾸자고 했어요 · 손님 답 기다리는 중</Text> : null}
      {children}
    </Card>
  );
}

const s = StyleSheet.create({
  top: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  time: { fontSize: 17, fontWeight: '800', color: C.accText },
  item: { fontSize: 18, fontWeight: '800', color: C.ink },
  svc: { fontSize: 14, color: C.mut },
  req: { fontSize: 14, color: C.ink, backgroundColor: C.soft, borderRadius: 10, padding: 10, overflow: 'hidden' },
  prop: { fontSize: 13, color: C.mut },
});
