import { addDaysYmd, Btn, byTime, Card, colors as C, dateLabel, DemoBadge, H, isActive, Note, Screen, useAuth, useBiz, weekday, ymd } from '@matgim/core';
import Ionicons from '@expo/vector-icons/Ionicons';
import { router } from 'expo-router';
import { useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import { BookingCard } from '@/features/booking-card';
import { notify, run } from '@/features/notify';

export default function Bookings() {
  const { bookings, profile, decideBooking, demoBooking } = useBiz();
  const { auth } = useAuth();
  const today = ymd(new Date());
  const [day, setDay] = useState(today);
  const days = useMemo(() => Array.from({ length: profile.booking.days }, (_, i) => addDaysYmd(today, i)), [today, profile.booking.days]);

  const requests = bookings.filter((b) => b.status === 'requested').sort(byTime);
  const waiting = bookings.filter((b) => b.status === 'proposed').sort(byTime);
  const ofDay = bookings.filter((b) => b.date === day && b.status !== 'requested' && b.status !== 'proposed').sort(byTime);
  const count = (d: string) => bookings.filter((b) => b.date === d && isActive(b)).length;
  const closed = (d: string) => profile.hours[(new Date(d + 'T00:00').getDay() + 6) % 7]?.closed;

  return (
    <Screen
      tabs
      title="예약"
      right={
        <Pressable onPress={() => router.push('/booking-settings')} accessibilityRole="button" accessibilityLabel="예약 설정" hitSlop={10} style={s.gear}>
          <Ionicons name="settings-outline" size={22} color={C.ink} />
        </Pressable>
      }>
      {auth.demo ? (
        <View style={s.demo}>
          <DemoBadge text="시연 모드 · 예약은 손님 앱에서 들어와요" />
          <Btn
            label="시연: 손님 예약 들어오기"
            kind="line"
            onPress={() =>
              run(async () => {
                const b = await demoBooking();
                if (b.status === 'confirmed') notify('자동 확정됐어요', `${dateLabel(b.date)} ${b.time} · ${b.item}`);
              })
            }
          />
        </View>
      ) : null}

      <Card tone="soft">
        <Text style={s.rule}>
          {profile.booking.auto ? '빈 시간 예약은 바로 확정돼요' : '예약이 오면 사장님이 수락해야 확정돼요'} · {profile.booking.slot}분 간격 · 같은 시간 {profile.booking.capacity}명
        </Text>
      </Card>

      {requests.length ? (
        <>
          <H sub="오래 두면 손님이 다른 가게로 가요. 수락하면 손님에게 확정 알림이 가요.">{`새 예약 요청 ${requests.length}`}</H>
          {requests.map((b) => (
            <BookingCard key={b.id} b={b} showDate>
              <View style={s.acts}>
                <Btn label="수락" onPress={() => run(() => decideBooking(b.id, { type: 'accept' }))} style={{ flex: 1 }} />
                <Btn label="거절 · 시간 변경" kind="line" onPress={() => router.push({ pathname: '/booking/[id]', params: { id: b.id } })} style={{ flex: 1.3 }} />
              </View>
            </BookingCard>
          ))}
        </>
      ) : null}

      {waiting.length ? (
        <>
          <H>{`손님 답 기다리는 중 ${waiting.length}`}</H>
          {waiting.map((b) => (
            <BookingCard key={b.id} b={b} showDate />
          ))}
        </>
      ) : null}

      <H>일정</H>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={s.days}>
        {days.map((d) => {
          const on = d === day;
          const n = count(d);
          return (
            <Pressable key={d} onPress={() => setDay(d)} style={[s.day, on && s.dayOn]} accessibilityRole="button" accessibilityState={{ selected: on }} accessibilityLabel={`${dateLabel(d)} 예약 ${n}건`}>
              <Text style={[s.dw, on && s.dOnT, weekday(d) === '일' && !on && { color: C.danger }]}>{d === today ? '오늘' : weekday(d)}</Text>
              <Text style={[s.dn, on && s.dOnT]}>{Number(d.slice(8))}</Text>
              <Text style={[s.dc, on && s.dOnT]}>{closed(d) ? '휴무' : n ? `${n}건` : ' '}</Text>
            </Pressable>
          );
        })}
      </ScrollView>
      <Text style={s.dayT}>{dateLabel(day)}</Text>
      {ofDay.length ? (
        ofDay.map((b) => <BookingCard key={b.id} b={b} />)
      ) : (
        <Card tone="soft">
          <Text style={s.empty}>{closed(day) ? '쉬는 날이에요.' : '이 날은 확정된 예약이 없어요.'}</Text>
        </Card>
      )}
      <Note>손님이 도착하면 예약을 눌러 ‘도착 · 접수’를 하면 돼요. 손님 정보는 예약에 이미 들어 있어요.</Note>
    </Screen>
  );
}

const s = StyleSheet.create({
  gear: { padding: 4 },
  demo: { gap: 8 },
  rule: { fontSize: 13, color: C.mut, lineHeight: 19 },
  acts: { flexDirection: 'row', gap: 8, marginTop: 4 },
  days: { gap: 8, paddingRight: 8 },
  day: { width: 56, paddingVertical: 10, borderRadius: 14, borderWidth: 1.5, borderColor: C.line, alignItems: 'center', gap: 2 },
  dayOn: { backgroundColor: C.ink, borderColor: C.ink },
  dw: { fontSize: 12, color: C.mut, fontWeight: '600' },
  dn: { fontSize: 18, fontWeight: '800', color: C.ink },
  dc: { fontSize: 11, color: C.accText, fontWeight: '700' },
  dOnT: { color: '#fff' },
  dayT: { fontSize: 15, fontWeight: '700', color: C.ink },
  empty: { fontSize: 15, color: C.mut, textAlign: 'center', paddingVertical: 8 },
});
