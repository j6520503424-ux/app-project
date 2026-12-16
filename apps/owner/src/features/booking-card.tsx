import {
  BOOKING_LABEL, Card, colors as C, customerHistory, dateLabel, leftText, maskKrPhone, NOSHOW_LIMIT, Pill, priceText, replyLeft, timeRange, useBiz, type Booking,
} from '@matgim/core';
import { router } from 'expo-router';
import { StyleSheet, Text, View } from 'react-native';

/** 손님 한 줄 표시: 처음 · N번 왔어요 · 노쇼 N번 */
export function CustomerBadges({ b }: { b: Booking }) {
  const { bookings, jobs, notes } = useBiz();
  const h = customerHistory(b.customerPhone, bookings, jobs, b.id);
  return (
    <View style={s.badges}>
      {h.visits ? <Pill text={`${h.visits}번 왔어요`} tone="ok" /> : <Pill text="처음 오는 손님" tone="acc" />}
      {h.noshows ? <Pill text={`노쇼 ${h.noshows}번`} tone="warn" /> : null}
      {h.cancels ? <Pill text={`취소 ${h.cancels}번`} tone="mut" /> : null}
      {notes[b.customerPhone] ? <Pill text="메모 있음" tone="mut" /> : null}
    </View>
  );
}

export function BookingCard({ b, showDate, children }: { b: Booking; showDate?: boolean; children?: React.ReactNode }) {
  const { profile, bookings } = useBiz();
  const l = BOOKING_LABEL[b.status];
  const left = replyLeft(b, profile.booking);
  const noshows = bookings.filter((x) => x.customerPhone === b.customerPhone && x.status === 'noshow').length;
  return (
    <Card onPress={() => router.push({ pathname: '/booking/[id]', params: { id: b.id } })} label={`${b.time} ${b.item} ${b.service} ${l.text}`}>
      <View style={s.top}>
        <Text style={s.time}>
          {showDate ? `${dateLabel(b.date, true)} ` : ''}
          {timeRange(b.time, b.minutes)}
        </Text>
        <Pill text={l.text} tone={l.tone} />
      </View>
      <Text style={s.item} numberOfLines={1}>
        {b.item}
      </Text>
      <Text style={s.svc} numberOfLines={1}>
        {b.service} · {priceText(b)} · {maskKrPhone(b.customerPhone)}
      </Text>
      <CustomerBadges b={b} />
      {b.request ? (
        <Text style={s.req} numberOfLines={2}>
          “{b.request}”
        </Text>
      ) : null}
      {b.status === 'proposed' && b.proposed ? (
        <Text style={s.prop}>
          {dateLabel(b.proposed.date, true)} {b.proposed.time}로 바꾸자고 했어요 · {b.fromConfirmed ? '손님이 거절하면 원래 시간 그대로' : '손님 답 기다리는 중'}
        </Text>
      ) : null}
      {left !== null ? (
        <Text style={[s.left, left < 30 && s.leftHot]}>
          ⏱ {leftText(left)}
          {left < 30 ? ' · 지나면 자동으로 취소돼요' : ''}
        </Text>
      ) : null}
      {b.status === 'requested' && profile.booking.auto && profile.booking.noshowGuard && noshows >= NOSHOW_LIMIT ? (
        <Text style={s.prop}>노쇼가 {noshows}번 있는 손님이라 바로 확정하지 않았어요.</Text>
      ) : null}
      {children}
    </Card>
  );
}

const s = StyleSheet.create({
  top: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  time: { fontSize: 17, fontWeight: '800', color: C.accText },
  item: { fontSize: 18, fontWeight: '800', color: C.ink },
  svc: { fontSize: 14, color: C.mut },
  badges: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  req: { fontSize: 14, color: C.ink, backgroundColor: C.soft, borderRadius: 10, padding: 10, overflow: 'hidden' },
  prop: { fontSize: 13, color: C.mut },
  left: { fontSize: 13, color: C.mut, fontWeight: '600' },
  leftHot: { color: C.danger },
});
