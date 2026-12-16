import {
  addDaysYmd, Btn, byTime, Card, colors as C, dateLabel, dayBlocked, DemoBadge, hoursOn, isActive, Note, replyLeft, Screen, useAuth, useBiz, weekday, ymd,
  type Booking,
} from '@matgim/core';
import Ionicons from '@expo/vector-icons/Ionicons';
import { router } from 'expo-router';
import { useMemo, useState, type ReactNode } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import { BookingCard } from '@/features/booking-card';
import { DayTimeline } from '@/features/day-timeline';
import { notify, run } from '@/features/notify';
import { mondayOf, WeekGrid } from '@/features/week-grid';

type Mode = 'week' | 'day' | 'list';
const md = (d: string) => `${Number(d.slice(5, 7))}월 ${Number(d.slice(8))}일`;
const short = (d: string, time: string) => `${Number(d.slice(5, 7))}/${Number(d.slice(8))}(${weekday(d)}) ${time}`;
const open = (id: string) => router.push({ pathname: '/booking/[id]', params: { id } });

export default function Bookings() {
  const { bookings, profile, decideBooking, demoBooking, removeBlock } = useBiz();
  const { auth } = useAuth();
  const today = ymd(new Date());
  const [day, setDay] = useState(today);
  const [view, setView] = useState<Mode>('week');
  const [week, setWeek] = useState(mondayOf(today));
  const r = profile.booking;
  const last = addDaysYmd(today, r.days - 1);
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
  const canPrev = week > mondayOf(today);
  const canNext = addDaysYmd(week, 7) <= last;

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

      <View style={s.tags}>
        <Tag n={coming} label="올 손님" />
        <Tag n={late} label="늦음" hot={late > 0} />
        <Tag n={arrived} label="도착" />
        <Tag n={requests.length} label="요청" hot={requests.length > 0} />
      </View>
      {late ? <Note>시간이 지났는데 안 온 손님이 있어요. 예약을 눌러 도착 접수나 노쇼 처리를 해 주세요.</Note> : null}

      <View style={s.bar}>
        <View style={s.seg} accessibilityRole="tablist">
          {(['week', 'day', 'list'] as const).map((v) => (
            <Pressable key={v} onPress={() => setView(v)} accessibilityRole="tab" accessibilityState={{ selected: view === v }} style={[s.segB, view === v && s.segOn]}>
              <Text style={[s.segT, view === v && s.segTOn]}>{v === 'week' ? '주' : v === 'day' ? '일' : '목록'}</Text>
            </Pressable>
          ))}
        </View>
        <Pressable onPress={() => router.push({ pathname: '/booking-block', params: { date: view === 'week' ? today : day } })} accessibilityRole="button" style={s.blockBtn} hitSlop={6}>
          <Ionicons name="remove-circle-outline" size={16} color={C.ink} />
          <Text style={s.blockBtnT}>시간 막기</Text>
        </Pressable>
      </View>

      {view === 'week' ? (
        <>
          <View style={s.weekNav}>
            <Pressable disabled={!canPrev} onPress={() => setWeek(addDaysYmd(week, -7))} accessibilityRole="button" accessibilityLabel="지난주" hitSlop={8} style={[s.navB, !canPrev && { opacity: 0.3 }]}>
              <Ionicons name="chevron-back" size={18} color={C.ink} />
            </Pressable>
            <Text style={s.weekT}>
              {md(week)} ({weekday(week)}) ~ {md(addDaysYmd(week, 6))} ({weekday(addDaysYmd(week, 6))})
            </Text>
            <Pressable disabled={!canNext} onPress={() => setWeek(addDaysYmd(week, 7))} accessibilityRole="button" accessibilityLabel="다음 주" hitSlop={8} style={[s.navB, !canNext && { opacity: 0.3 }]}>
              <Ionicons name="chevron-forward" size={18} color={C.ink} />
            </Pressable>
            {week !== mondayOf(today) ? (
              <Pressable onPress={() => setWeek(mondayOf(today))} accessibilityRole="button" style={s.todayB}>
                <Text style={s.todayT}>오늘</Text>
              </Pressable>
            ) : null}
          </View>
          <WeekGrid
            start={week}
            onBooking={(b) => open(b.id)}
            onDay={(d) => {
              setDay(d < today ? today : d > last ? last : d);
              setView('day');
            }}
          />
          <Legends />
          <Note>요일을 누르면 그날 시간표를 크게 봐요. 예약을 누르면 자세히 봐요.</Note>
        </>
      ) : (
        <>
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
          <Text style={s.dayT}>{dateLabel(day)}</Text>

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
          ) : whole && !ofDay.length ? null : view === 'day' ? (
            <>
              <DayTimeline date={day} onBooking={(b) => open(b.id)} onEmpty={(time) => router.push({ pathname: '/booking-block', params: { date: day, from: time } })} />
              <Legends />
              <Note>작업 시간만큼 칸을 차지해요. 빈 칸을 누르면 그 시간을 막을 수 있어요.</Note>
            </>
          ) : ofDay.length ? (
            ofDay.map((b) => <BookingCard key={b.id} b={b} />)
          ) : (
            <Card tone="soft">
              <Text style={s.empty}>이 날은 예약이 없어요.</Text>
            </Card>
          )}
        </>
      )}
      {requests.length ? (
        <Inbox title={`답할 요청 ${requests.length}`} sub={`${r.replyHours}시간 안에 답하지 않으면 자동 취소돼요`}>
          {requests.map((b) => (
            <InboxRow key={b.id} b={b} onAccept={() => run(() => decideBooking(b.id, { type: 'accept' }))} />
          ))}
        </Inbox>
      ) : null}

      {waiting.length ? (
        <Inbox title={`손님 답 기다리는 중 ${waiting.length}`} sub="손님이 바뀐 시간을 수락하면 확정돼요">
          {waiting.map((b) => (
            <InboxRow key={b.id} b={b} />
          ))}
        </Inbox>
      ) : null}

    </Screen>
  );
}

function Inbox({ title, sub, children }: { title: string; sub: string; children: ReactNode }) {
  return (
    <View style={s.inbox}>
      <View style={s.inHead}>
        <Ionicons name="mail-unread-outline" size={17} color={C.ink} />
        <Text style={s.inT} accessibilityRole="header">
          {title}
        </Text>
      </View>
      <Text style={s.inS}>{sub}</Text>
      {children}
    </View>
  );
}

function InboxRow({ b, onAccept }: { b: Booking; onAccept?: () => void }) {
  const { profile, bookings } = useBiz();
  const left = replyLeft(b, profile.booking);
  const noshows = bookings.filter((x) => x.customerPhone === b.customerPhone && x.status === 'noshow').length;
  const at = b.status === 'proposed' && b.proposed ? b.proposed : b;
  const leftT = left === null ? null : left <= 0 ? '곧 자동 취소' : left < 60 ? `${left}분 남음` : `${Math.floor(left / 60)}시간 ${left % 60 ? `${left % 60}분 ` : ''}남음`;
  return (
    <View style={s.row}>
      <Pressable style={s.rowMain} onPress={() => open(b.id)} accessibilityRole="button" accessibilityLabel={`${b.item} ${b.service} ${dateLabel(at.date)} ${at.time} 자세히`}>
        <View style={s.rowIcon}>
          <Ionicons name="car-outline" size={18} color={C.mut} />
        </View>
        <View style={{ flex: 1, gap: 2 }}>
          <Text style={s.rowT} numberOfLines={1}>
            {b.item.split(' · ')[0]} · {b.service}
          </Text>
          <Text style={s.rowS} numberOfLines={1}>
            {b.status === 'proposed' && b.proposed ? (
              <>
                <Text style={s.strike}>{short(b.date, b.time)}</Text> → {short(b.proposed.date, b.proposed.time)}
              </>
            ) : (
              short(at.date, at.time)
            )}
          </Text>
          {leftT || noshows ? (
            <Text style={s.rowS} numberOfLines={1}>
              {leftT ? <Text style={[s.left, left !== null && left < 30 && { color: C.danger }]}>{leftT}</Text> : null}
              {leftT && noshows ? ' · ' : ''}
              {noshows ? <Text style={s.ns}>노쇼 {noshows}번</Text> : null}
            </Text>
          ) : null}
        </View>
      </Pressable>
      {onAccept ? (
        <View style={s.rowActs}>
          <IconBtn name="checkmark" label="수락" tone="ok" onPress={onAccept} />
          <IconBtn name="time-outline" label="시간 바꾸자고 하기" onPress={() => open(b.id)} />
          <IconBtn name="close" label="거절" onPress={() => open(b.id)} />
        </View>
      ) : (
        <Ionicons name="chevron-forward" size={18} color={C.mut} />
      )}
    </View>
  );
}

function IconBtn({ name, label, onPress, tone }: { name: keyof typeof Ionicons.glyphMap; label: string; onPress: () => void; tone?: 'ok' }) {
  return (
    <Pressable onPress={onPress} accessibilityRole="button" accessibilityLabel={label} hitSlop={4} style={[s.ib, tone === 'ok' && s.ibOk]}>
      <Ionicons name={name} size={18} color={tone === 'ok' ? '#fff' : C.ink} />
    </Pressable>
  );
}

function Tag({ n, label, hot }: { n: number; label: string; hot?: boolean }) {
  return (
    <View style={[s.tag, hot && s.tagHot]}>
      <Text style={[s.tagT, hot && { color: C.danger }]}>{label}</Text>
      <View style={[s.tagN, hot && { backgroundColor: C.danger }]}>
        <Text style={[s.tagNT, hot && { color: '#fff' }]}>{n}</Text>
      </View>
    </View>
  );
}

function Legends() {
  return (
    <View style={s.legend}>
      <Legend color={C.acc} text="확정" />
      <Legend color="#e6a700" text="요청·바꾸는 중" />
      <Legend color="#1f9d55" text="도착·접수" />
      <Legend color="#9a9da5" text="막음·쉬는 시간" />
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
  tags: { flexDirection: 'row', gap: 6 },
  tag: { flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 4, borderWidth: 1, borderColor: C.line, borderRadius: 10, paddingLeft: 9, paddingRight: 5, paddingVertical: 6, backgroundColor: '#fff' },
  tagHot: { borderColor: '#f3c4d3', backgroundColor: '#fff5f8' },
  tagT: { fontSize: 12, color: C.ink, fontWeight: '600' },
  tagN: { minWidth: 20, height: 20, borderRadius: 10, backgroundColor: C.soft, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 5 },
  tagNT: { fontSize: 12, fontWeight: '800', color: C.ink },
  inbox: { borderWidth: 1, borderColor: C.line, borderRadius: 14, padding: 12, gap: 4, backgroundColor: '#fff' },
  inHead: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  inT: { fontSize: 15, fontWeight: '800', color: C.ink },
  inS: { fontSize: 12, color: C.mut, marginBottom: 2 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingVertical: 8, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: C.line },
  rowMain: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 10 },
  rowIcon: { width: 34, height: 34, borderRadius: 10, backgroundColor: C.soft, alignItems: 'center', justifyContent: 'center' },
  rowT: { fontSize: 14, fontWeight: '700', color: C.ink },
  rowS: { fontSize: 12, color: C.mut },
  left: { color: C.accText, fontWeight: '700' },
  ns: { color: '#8a5a00', fontWeight: '700' },
  strike: { textDecorationLine: 'line-through' },
  rowActs: { flexDirection: 'row', gap: 6 },
  ib: { width: 34, height: 34, borderRadius: 9, borderWidth: 1, borderColor: C.line, alignItems: 'center', justifyContent: 'center', backgroundColor: '#fff' },
  ibOk: { backgroundColor: '#1f9d55', borderColor: '#1f9d55' },
  bar: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 4 },
  seg: { flexDirection: 'row', backgroundColor: C.soft, borderRadius: 10, padding: 3 },
  segB: { paddingHorizontal: 14, paddingVertical: 6, borderRadius: 8 },
  segOn: { backgroundColor: '#fff' },
  segT: { fontSize: 13, color: C.mut, fontWeight: '600' },
  segTOn: { color: C.accText, fontWeight: '800' },
  blockBtn: { flexDirection: 'row', alignItems: 'center', gap: 4, borderWidth: 1, borderColor: C.line, borderRadius: 10, paddingHorizontal: 10, paddingVertical: 6 },
  blockBtnT: { fontSize: 13, fontWeight: '700', color: C.ink },
  weekNav: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  navB: { width: 30, height: 30, borderRadius: 8, borderWidth: 1, borderColor: C.line, alignItems: 'center', justifyContent: 'center' },
  weekT: { flex: 1, textAlign: 'center', fontSize: 14, fontWeight: '700', color: C.ink },
  todayB: { borderWidth: 1, borderColor: C.line, borderRadius: 8, paddingHorizontal: 10, paddingVertical: 5 },
  todayT: { fontSize: 13, fontWeight: '700', color: C.ink },
  days: { gap: 8, paddingRight: 8 },
  day: { width: 56, paddingVertical: 10, borderRadius: 14, borderWidth: 1.5, borderColor: C.line, alignItems: 'center', gap: 2 },
  dayOn: { backgroundColor: C.ink, borderColor: C.ink },
  dw: { fontSize: 12, color: C.mut, fontWeight: '600' },
  dn: { fontSize: 18, fontWeight: '800', color: C.ink },
  dc: { fontSize: 11, color: C.accText, fontWeight: '700' },
  dcOff: { color: C.mut },
  dOnT: { color: '#fff' },
  dayT: { fontSize: 15, fontWeight: '700', color: C.ink },
  blk: { flexDirection: 'row', alignItems: 'center', gap: 8, backgroundColor: C.soft, borderRadius: 12, paddingHorizontal: 12, paddingVertical: 10 },
  blkT: { flex: 1, fontSize: 14, color: C.ink },
  blkX: { fontSize: 14, fontWeight: '700', color: C.accText },
  empty: { fontSize: 15, color: C.mut, textAlign: 'center', paddingVertical: 8, lineHeight: 22 },
  legend: { flexDirection: 'row', flexWrap: 'wrap', gap: 12 },
  lg: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  lgDot: { width: 10, height: 10, borderRadius: 3 },
  lgT: { fontSize: 12, color: C.mut },
});
