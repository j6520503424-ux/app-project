import {
  addDaysYmd, Btn, byTime, Card, colors as C, dateLabel, dayBlocked, DemoBadge, H, hoursOn, isActive, Note, replyLeft, Screen, useAuth, useBiz, weekday, ymd,
} from '@matgim/core';
import Ionicons from '@expo/vector-icons/Ionicons';
import { router } from 'expo-router';
import { useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import { BookingCard } from '@/features/booking-card';
import { DayTimeline } from '@/features/day-timeline';
import { notify, run } from '@/features/notify';

export default function Bookings() {
  const { bookings, profile, decideBooking, demoBooking, removeBlock } = useBiz();
  const { auth } = useAuth();
  const today = ymd(new Date());
  const [day, setDay] = useState(today);
  const [view, setView] = useState<'grid' | 'list'>('grid');
  const r = profile.booking;
  const days = useMemo(() => Array.from({ length: r.days }, (_, i) => addDaysYmd(today, i)), [today, r.days]);

  // 답 기한이 가까운 요청부터
  const requests = bookings
    .filter((b) => b.status === 'requested')
    .sort((a, b) => (replyLeft(a, r) ?? 1e9) - (replyLeft(b, r) ?? 1e9) || byTime(a, b));
  const waiting = bookings.filter((b) => b.status === 'proposed').sort(byTime);
  const ofDay = bookings.filter((b) => b.date === day && b.status !== 'requested').sort(byTime);
  const count = (d: string) => bookings.filter((b) => b.date === d && isActive(b)).length;
  const todays = bookings.filter((b) => b.date === today);
  const nowHm = new Date().toTimeString().slice(0, 5);
  const coming = todays.filter((b) => b.status === 'confirmed' && b.time >= nowHm).length;
  const late = todays.filter((b) => b.status === 'confirmed' && b.time < nowHm).length;
  const arrived = todays.filter((b) => b.status === 'done').length;
  const dayBlocks = profile.blocks.filter((b) => b.date === day);
  const off = !hoursOn(profile, day);
  const whole = dayBlocked(profile, day);

  return (
    <Screen
      tabs
      title="예약"
      right={
        <View style={s.icons}>
          <Pressable onPress={() => router.push('/booking-history')} accessibilityRole="button" accessibilityLabel="예약 기록" hitSlop={8} style={s.icon}>
            <Ionicons name="time-outline" size={23} color={C.ink} />
          </Pressable>
          <Pressable onPress={() => router.push('/booking-settings')} accessibilityRole="button" accessibilityLabel="예약 설정" hitSlop={8} style={s.icon}>
            <Ionicons name="settings-outline" size={22} color={C.ink} />
          </Pressable>
        </View>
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
                notify(b.status === 'confirmed' ? '자동 확정됐어요' : '새 예약 요청이 왔어요', `${dateLabel(b.date)} ${b.time} · ${b.item}`);
              })
            }
          />
        </View>
      ) : null}

      <View style={s.stats}>
        <Stat n={coming} label="오늘 올 손님" />
        <Stat n={late} label="시간 지남" hot={late > 0} />
        <Stat n={arrived} label="도착·접수" />
        <Stat n={requests.length} label="답할 요청" hot={requests.length > 0} />
      </View>
      {late ? <Note>시간이 지났는데 안 온 손님이 있어요. 예약을 눌러 도착 접수나 노쇼 처리를 해 주세요.</Note> : null}

      {requests.length ? (
        <>
          <H sub={`${r.replyHours}시간 안에 답하지 않으면 자동 취소돼요. 수락하면 손님에게 확정 알림이 가요.`}>{`새 예약 요청 ${requests.length}`}</H>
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
          <H sub="손님이 바뀐 시간을 수락하면 확정돼요.">{`손님 답 기다리는 중 ${waiting.length}`}</H>
          {waiting.map((b) => (
            <BookingCard key={b.id} b={b} showDate />
          ))}
        </>
      ) : null}

      <View style={s.hRow}>
        <H>일정</H>
        <Pressable onPress={() => router.push({ pathname: '/booking-block', params: { date: day } })} accessibilityRole="button" style={s.blockBtn} hitSlop={6}>
          <Ionicons name="remove-circle-outline" size={17} color={C.ink} />
          <Text style={s.blockBtnT}>시간 막기</Text>
        </Pressable>
      </View>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={s.days}>
        {days.map((d) => {
          const on = d === day;
          const n = count(d);
          const tag = !hoursOn(profile, d) ? '휴무' : dayBlocked(profile, d) ? '막음' : n ? `${n}건` : ' ';
          return (
            <Pressable key={d} onPress={() => setDay(d)} style={[s.day, on && s.dayOn]} accessibilityRole="button" accessibilityState={{ selected: on }} accessibilityLabel={`${dateLabel(d)} ${tag.trim() || '예약 없음'}`}>
              <Text style={[s.dw, on && s.dOnT, weekday(d) === '일' && !on && { color: C.danger }]}>{d === today ? '오늘' : weekday(d)}</Text>
              <Text style={[s.dn, on && s.dOnT]}>{Number(d.slice(8))}</Text>
              <Text style={[s.dc, (tag === '휴무' || tag === '막음') && s.dcOff, on && s.dOnT]}>{tag}</Text>
            </Pressable>
          );
        })}
      </ScrollView>

      <View style={s.dayHead}>
        <Text style={s.dayT}>{dateLabel(day)}</Text>
        <View style={s.seg} accessibilityRole="tablist">
          {(['grid', 'list'] as const).map((v) => (
            <Pressable key={v} onPress={() => setView(v)} accessibilityRole="tab" accessibilityState={{ selected: view === v }} style={[s.segB, view === v && s.segOn]}>
              <Text style={[s.segT, view === v && s.segTOn]}>{v === 'grid' ? '시간표' : '목록'}</Text>
            </Pressable>
          ))}
        </View>
      </View>

      {dayBlocks.map((k) => (
        <View key={k.id} style={s.blk}>
          <Ionicons name="remove-circle" size={18} color={C.mut} />
          <Text style={s.blkT}>
            {k.from ? `${k.from}~${k.to}` : '하루 종일'} 예약 안 받음 · {k.reason}
          </Text>
          <Pressable onPress={() => run(() => removeBlock(k.id))} accessibilityRole="button" accessibilityLabel="막은 시간 풀기" hitSlop={8}>
            <Text style={s.blkX}>풀기</Text>
          </Pressable>
        </View>
      ))}

      {off && !ofDay.length ? (
        <Card tone="soft">
          <Text style={s.empty}>쉬는 날이에요. 영업일은 ‘가게 꾸미기 › 영업시간’에서 바꿔요.</Text>
        </Card>
      ) : whole && !ofDay.length ? null : view === 'grid' ? (
        <>
          <DayTimeline
            date={day}
            onBooking={(b) => router.push({ pathname: '/booking/[id]', params: { id: b.id } })}
            onEmpty={(time) => router.push({ pathname: '/booking-block', params: { date: day, from: time } })}
          />
          <View style={s.legend}>
            <Legend color={C.acc} text="확정" />
            <Legend color="#e6a700" text="요청·바꾸는 중" />
            <Legend color="#1f9d55" text="도착·접수" />
            <Legend color="#9a9da5" text="막음·쉬는 시간" />
          </View>
          <Note>작업 시간만큼 칸을 차지해요. 빈 칸을 누르면 그 시간을 막을 수 있어요.</Note>
        </>
      ) : ofDay.length ? (
        ofDay.map((b) => <BookingCard key={b.id} b={b} />)
      ) : (
        <Card tone="soft">
          <Text style={s.empty}>이 날은 예약이 없어요.</Text>
        </Card>
      )}
    </Screen>
  );
}

function Stat({ n, label, hot }: { n: number; label: string; hot?: boolean }) {
  return (
    <View style={s.stat}>
      <Text style={[s.statN, hot && { color: C.danger }]}>{n}</Text>
      <Text style={s.statL}>{label}</Text>
    </View>
  );
}

function Legend({ color, text }: { color: string; text: string }) {
  return (
    <View style={s.lg}>
      <View style={[s.lgDot, { backgroundColor: color }]} />
      <Text style={s.lgT}>{text}</Text>
    </View>
  );
}

const s = StyleSheet.create({
  icons: { flexDirection: 'row', gap: 6 },
  icon: { padding: 4 },
  demo: { gap: 8 },
  stats: { flexDirection: 'row', backgroundColor: C.soft, borderRadius: 16, paddingVertical: 12 },
  stat: { flex: 1, alignItems: 'center', gap: 2 },
  statN: { fontSize: 22, fontWeight: '800', color: C.ink },
  statL: { fontSize: 12, color: C.mut },
  acts: { flexDirection: 'row', gap: 8, marginTop: 4 },
  hRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  blockBtn: { flexDirection: 'row', alignItems: 'center', gap: 4, borderWidth: 1.5, borderColor: C.line, borderRadius: 10, paddingHorizontal: 10, paddingVertical: 6, marginTop: 8 },
  blockBtnT: { fontSize: 13, fontWeight: '700', color: C.ink },
  days: { gap: 8, paddingRight: 8 },
  day: { width: 56, paddingVertical: 10, borderRadius: 14, borderWidth: 1.5, borderColor: C.line, alignItems: 'center', gap: 2 },
  dayOn: { backgroundColor: C.ink, borderColor: C.ink },
  dw: { fontSize: 12, color: C.mut, fontWeight: '600' },
  dn: { fontSize: 18, fontWeight: '800', color: C.ink },
  dc: { fontSize: 11, color: C.accText, fontWeight: '700' },
  dcOff: { color: C.mut },
  dOnT: { color: '#fff' },
  dayHead: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  dayT: { fontSize: 15, fontWeight: '700', color: C.ink },
  seg: { flexDirection: 'row', backgroundColor: C.soft, borderRadius: 10, padding: 3 },
  segB: { paddingHorizontal: 12, paddingVertical: 6, borderRadius: 8 },
  segOn: { backgroundColor: '#fff' },
  segT: { fontSize: 13, color: C.mut, fontWeight: '600' },
  segTOn: { color: C.ink, fontWeight: '800' },
  blk: { flexDirection: 'row', alignItems: 'center', gap: 8, backgroundColor: C.soft, borderRadius: 12, paddingHorizontal: 12, paddingVertical: 10 },
  blkT: { flex: 1, fontSize: 14, color: C.ink },
  blkX: { fontSize: 14, fontWeight: '700', color: C.accText },
  empty: { fontSize: 15, color: C.mut, textAlign: 'center', paddingVertical: 8, lineHeight: 22 },
  legend: { flexDirection: 'row', flexWrap: 'wrap', gap: 12 },
  lg: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  lgDot: { width: 10, height: 10, borderRadius: 3 },
  lgT: { fontSize: 12, color: C.mut },
});
