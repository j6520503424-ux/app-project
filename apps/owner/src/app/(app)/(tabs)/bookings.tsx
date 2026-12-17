import {
  addDaysYmd, byTime, colors as C, dateLabel, dayBlocked, hoursOn, maskKrPhone, Note, Pill, quoteOn, quoteView, replyLeft, Screen, toMin, useAuth, useBiz, weekday, ymd,
  type Booking,
} from '@matgim/core';
import Ionicons from '@expo/vector-icons/Ionicons';
import { router } from 'expo-router';
import { useState, type ReactNode } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { DayTimeline } from '@/features/day-timeline';
import { MonthCalendar } from '@/features/month-calendar';
import { notify, run } from '@/features/notify';

const open = (id: string) => router.push({ pathname: '/booking/[id]', params: { id } });
const short = (d: string, time: string) => `${Number(d.slice(5, 7))}/${Number(d.slice(8))}(${weekday(d)}) ${time}`;
const leftText = (left: number | null) =>
  left === null ? null : left <= 0 ? '곧 자동 취소' : left < 60 ? `${left}분 남음` : `${Math.floor(left / 60)}시간 ${left % 60 ? `${left % 60}분 ` : ''}남음`;

const PILL: Partial<Record<Booking['status'], { text: string; tone: 'acc' | 'ok' | 'warn' | 'mut' }>> = {
  confirmed: { text: '확정', tone: 'acc' },
  done: { text: '도착', tone: 'ok' },
  requested: { text: '요청', tone: 'warn' },
  proposed: { text: '바꾸는 중', tone: 'warn' },
  noshow: { text: '노쇼', tone: 'mut' },
};

type Line =
  | { kind: 'booking'; at: number; b: Booking }
  | { kind: 'break'; at: number; text: string }
  | { kind: 'block'; at: number; text: string; id: string };

export default function Bookings() {
  const { bookings, profile, decideBooking, demoBooking, removeBlock, quotes, shop } = useBiz();
  const qTodo = quotes.filter((q) => ['requested', 'visit'].includes(quoteView(q))).length;
  const qSent = quotes.filter((q) => quoteView(q) === 'quoted').length;
  const { auth } = useAuth();
  const today = ymd(new Date());
  const [day, setDay] = useState(today);
  const [month, setMonth] = useState(today.slice(0, 7));
  const [inbox, setInbox] = useState(false);
  const [grid, setGrid] = useState(false);
  const r = profile.booking;
  const min = `${today.slice(0, 7)}-01`;
  const max = addDaysYmd(today, r.days - 1);

  // 답 기한이 가까운 요청부터
  const requests = bookings
    .filter((b) => b.status === 'requested')
    .sort((a, b) => (replyLeft(a, r) ?? 1e9) - (replyLeft(b, r) ?? 1e9) || byTime(a, b));
  const waiting = bookings.filter((b) => b.status === 'proposed').sort(byTime);
  const soonest = requests.length ? replyLeft(requests[0], r) : null;
  const nowHm = new Date().toTimeString().slice(0, 5);
  const late = bookings.filter((b) => b.date === today && b.status === 'confirmed' && b.time < nowHm).length;

  const ofDay = bookings.filter((b) => b.date === day && PILL[b.status]).sort(byTime);
  const off = !hoursOn(profile, day);
  const whole = dayBlocked(profile, day);
  const lines: Line[] = [
    ...ofDay.map((b) => ({ kind: 'booking' as const, at: toMin(b.time), b })),
    ...(!off && !whole && r.breakFrom && r.breakTo ? [{ kind: 'break' as const, at: toMin(r.breakFrom), text: `${r.breakFrom}–${r.breakTo} 쉬는 시간` }] : []),
    ...profile.blocks
      .filter((k) => k.date === day && k.from)
      .map((k) => ({ kind: 'block' as const, at: toMin(k.from), text: `${k.from}–${k.to} 막음 · ${k.reason}`, id: k.id })),
  ].sort((a, b) => a.at - b.at || (a.kind === 'booking' ? 1 : -1));
  const pick = (d: string) => {
    setDay(d);
    setMonth(d.slice(0, 7));
  };

  return (
    <Screen
      tabs
      title="예약"
      right={
        <View style={s.icons}>
          <Pressable onPress={() => router.push({ pathname: '/booking-block', params: { date: day < today ? today : day } })} accessibilityRole="button" accessibilityLabel="시간 막기" hitSlop={8} style={s.icon}>
            <Ionicons name="remove-circle-outline" size={23} color={C.ink} />
          </Pressable>
          <Pressable onPress={() => router.push('/booking-history')} accessibilityRole="button" accessibilityLabel="예약 기록" hitSlop={8} style={s.icon}>
            <Ionicons name="time-outline" size={23} color={C.ink} />
          </Pressable>
          <Pressable onPress={() => router.push('/booking-settings')} accessibilityRole="button" accessibilityLabel="예약 설정" hitSlop={8} style={s.icon}>
            <Ionicons name="settings-outline" size={22} color={C.ink} />
          </Pressable>
        </View>
      }>
      {auth.demo ? (
        <Pressable
          style={s.demoBar}
          accessibilityRole="button"
          accessibilityLabel="시연: 손님 예약 들어오기"
          onPress={() =>
            run(async () => {
              const b = await demoBooking();
              notify(b.status === 'confirmed' ? '자동 확정됐어요' : '새 예약 요청이 왔어요', `${dateLabel(b.date)} ${b.time} · ${b.item}`);
            })
          }>
          <Text style={s.demoT}>시연 모드</Text>
          <Text style={s.demoA}>손님 예약 들어오기 ›</Text>
        </Pressable>
      ) : null}

      {requests.length || waiting.length ? (
        <View style={s.askWrap}>
          <Pressable onPress={() => setInbox(!inbox)} style={s.ask} accessibilityRole="button" accessibilityState={{ expanded: inbox }}>
            <Text style={s.askT} numberOfLines={1}>
              {requests.length ? `답할 요청 ${requests.length}` : `손님 답 기다리는 중 ${waiting.length}`}
              {requests.length && leftText(soonest) ? ` · ${leftText(soonest)}` : ''}
              {requests.length && waiting.length ? <Text style={s.askS}>{`  ·  답 기다림 ${waiting.length}`}</Text> : null}
            </Text>
            <Ionicons name={inbox ? 'chevron-up' : 'chevron-down'} size={18} color={C.accText} />
          </Pressable>
          {inbox ? (
            <View style={s.inbox}>
              {requests.map((b) => (
                <InboxRow key={b.id} b={b} onAccept={() => run(() => decideBooking(b.id, { type: 'accept' }))} />
              ))}
              {waiting.length ? <Text style={s.inSub}>손님이 바뀐 시간을 수락하면 확정돼요</Text> : null}
              {waiting.map((b) => (
                <InboxRow key={b.id} b={b} />
              ))}
            </View>
          ) : null}
        </View>
      ) : null}
      {quoteOn(shop) || quotes.length ? (
        <Pressable onPress={() => router.push('/quotes')} style={s.quote} accessibilityRole="button" accessibilityLabel="견적 요청 보기">
          <Ionicons name="document-text-outline" size={20} color={C.ink} />
          <View style={{ flex: 1, gap: 1 }}>
            <Text style={s.quoteT}>견적 요청{qTodo ? <Text style={{ color: C.accText }}>{` · 답할 것 ${qTodo}`}</Text> : null}</Text>
            <Text style={s.quoteS} numberOfLines={1}>
              {qSent ? `손님 답 기다리는 견적 ${qSent}` : '사진을 보고 견적을 보내면, 손님이 수락할 때 맡은 일이 돼요'}
            </Text>
          </View>
          <Ionicons name="chevron-forward" size={18} color={C.mut} />
        </Pressable>
      ) : null}
      {late ? <Note tone="err">{`시간이 지났는데 안 온 손님 ${late}명 · 예약을 눌러 도착 접수나 노쇼 처리를 해 주세요.`}</Note> : null}

      <MonthCalendar month={month} onMonth={setMonth} value={day} onChange={pick} min={min} max={max} />

      <View style={s.dayCard}>
        <View style={s.dayHead}>
          <Text style={s.dayT}>
            {Number(day.slice(5, 7))}월 {Number(day.slice(8))}일 ({weekday(day)}){day === today ? ' · 오늘' : ''}
            <Text style={s.dayN}>{ofDay.length ? `  ${ofDay.length}건` : ''}</Text>
          </Text>
          {!off && !whole ? (
            <Pressable onPress={() => setGrid(!grid)} accessibilityRole="button" hitSlop={8} style={s.mode}>
              <Ionicons name={grid ? 'list-outline' : 'grid-outline'} size={15} color={C.mut} />
              <Text style={s.modeT}>{grid ? '목록' : '시간표'}</Text>
            </Pressable>
          ) : null}
        </View>

        {whole ? (
          <Row2 left="종일" main={`예약 안 받음 · ${whole.reason}`} gray action={<Unblock onPress={() => run(() => removeBlock(whole.id))} />} />
        ) : null}

        {off && !ofDay.length ? (
          <Text style={s.empty}>쉬는 날이에요. 영업일은 ‘가게 꾸미기 › 영업시간’에서 바꿔요.</Text>
        ) : grid && !whole ? (
          <View style={{ paddingTop: 4 }}>
            <DayTimeline date={day} onBooking={(b) => open(b.id)} onEmpty={(time) => router.push({ pathname: '/booking-block', params: { date: day, from: time } })} />
          </View>
        ) : !ofDay.length && !whole ? (
          <Text style={s.empty}>이 날은 예약이 없어요.</Text>
        ) : (
          lines.map((l, i) =>
            l.kind === 'booking' ? (
              <BookingRow key={l.b.id} b={l.b} first={i === 0 && !whole} />
            ) : l.kind === 'break' ? (
              <Row2 key="break" main={l.text} gray band />
            ) : (
              <Row2 key={l.id} main={l.text} gray band action={<Unblock onPress={() => run(() => removeBlock(l.id))} />} />
            ),
          )
        )}
      </View>
    </Screen>
  );
}

function BookingRow({ b, first }: { b: Booking; first?: boolean }) {
  const p = PILL[b.status];
  const sub = [`${b.minutes}분`, maskKrPhone(b.customerPhone)];
  if (b.status === 'proposed' && b.proposed) sub.unshift(`→ ${b.proposed.date === b.date ? b.proposed.time : short(b.proposed.date, b.proposed.time)}`);
  return (
    <Pressable onPress={() => open(b.id)} style={[s.row, !first && s.rowLine]} accessibilityRole="button" accessibilityLabel={`${b.time} ${b.item} ${b.service} ${p?.text ?? ''}`}>
      <Text style={[s.time, b.status === 'noshow' && s.strike]} numberOfLines={1}>
        {b.time}
      </Text>
      <View style={s.vr} />
      <View style={{ flex: 1, gap: 2 }}>
        <Text style={[s.main, b.status === 'noshow' && s.strike]} numberOfLines={1}>
          {b.item.split(' · ')[0]} · {b.service}
        </Text>
        <Text style={s.sub} numberOfLines={1}>
          {sub.join(' · ')}
        </Text>
      </View>
      {p ? <Pill text={p.text} tone={p.tone} /> : null}
    </Pressable>
  );
}

function Row2({ left, main, gray, band, action }: { left?: string; main: string; gray?: boolean; band?: boolean; action?: ReactNode }) {
  return (
    <View style={[s.row2, band && s.band]}>
      {left ? <Text style={[s.time, gray && { color: C.mut }]}>{left}</Text> : null}
      <Text style={[s.bandT, !gray && { color: C.ink }]} numberOfLines={1}>
        {main}
      </Text>
      {action}
    </View>
  );
}

function Unblock({ onPress }: { onPress: () => void }) {
  return (
    <Pressable onPress={onPress} accessibilityRole="button" accessibilityLabel="막은 시간 풀기" hitSlop={8}>
      <Text style={s.unblock}>풀기</Text>
    </Pressable>
  );
}

function InboxRow({ b, onAccept }: { b: Booking; onAccept?: () => void }) {
  const { profile, bookings } = useBiz();
  const left = replyLeft(b, profile.booking);
  const noshows = bookings.filter((x) => x.customerPhone === b.customerPhone && x.status === 'noshow').length;
  const leftT = leftText(left);
  return (
    <View style={s.in}>
      <Pressable style={{ flex: 1, gap: 2 }} onPress={() => open(b.id)} accessibilityRole="button" accessibilityLabel={`${b.item} ${b.service} 자세히`}>
        <Text style={s.main} numberOfLines={1}>
          {b.item.split(' · ')[0]} · {b.service}
        </Text>
        <Text style={s.sub} numberOfLines={1}>
          {b.status === 'proposed' && b.proposed ? (
            <>
              <Text style={s.strike}>{short(b.date, b.time)}</Text> → {short(b.proposed.date, b.proposed.time)}
            </>
          ) : (
            short(b.date, b.time)
          )}
        </Text>
        {leftT || noshows ? (
          <Text style={s.sub} numberOfLines={1}>
            {leftT ? <Text style={[s.left, left !== null && left < 30 && { color: C.danger }]}>{leftT}</Text> : null}
            {leftT && noshows ? ' · ' : ''}
            {noshows ? <Text style={s.ns}>{`노쇼 ${noshows}번`}</Text> : null}
          </Text>
        ) : null}
      </Pressable>
      {onAccept ? (
        <View style={s.acts}>
          <Pressable onPress={onAccept} accessibilityRole="button" accessibilityLabel="수락" style={s.accept} hitSlop={4}>
            <Text style={s.acceptT}>수락</Text>
          </Pressable>
          <Pressable onPress={() => open(b.id)} accessibilityRole="button" accessibilityLabel="거절하거나 시간 바꾸기" hitSlop={4} style={s.other}>
            <Text style={s.otherT}>거절·변경</Text>
          </Pressable>
        </View>
      ) : (
        <Ionicons name="chevron-forward" size={18} color={C.mut} />
      )}
    </View>
  );
}

const s = StyleSheet.create({
  icons: { flexDirection: 'row', gap: 4 },
  icon: { padding: 4 },
  demoBar: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', backgroundColor: C.soft, borderRadius: 10, paddingHorizontal: 12, paddingVertical: 9 },
  demoT: { fontSize: 13, fontWeight: '700', color: C.mut },
  demoA: { fontSize: 13, fontWeight: '800', color: C.ink },
  quote: { flexDirection: 'row', alignItems: 'center', gap: 10, borderWidth: 1, borderColor: C.line, borderRadius: 14, backgroundColor: '#fff', paddingHorizontal: 14, paddingVertical: 12 },
  quoteT: { fontSize: 15, fontWeight: '800', color: C.ink },
  quoteS: { fontSize: 13, color: C.mut },
  askWrap: { backgroundColor: C.accSoft, borderRadius: 14, overflow: 'hidden' },
  ask: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 14, paddingVertical: 13 },
  askT: { flex: 1, fontSize: 15, fontWeight: '800', color: C.accText },
  askS: { fontWeight: '600', color: C.mut, fontSize: 13 },
  inbox: { backgroundColor: '#fff', marginHorizontal: 6, marginBottom: 6, borderRadius: 12, paddingHorizontal: 12 },
  inSub: { fontSize: 12, color: C.mut, paddingTop: 10 },
  in: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingVertical: 11, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: C.line },
  acts: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  accept: { backgroundColor: C.acc, borderRadius: 999, paddingHorizontal: 14, paddingVertical: 7 },
  acceptT: { color: '#fff', fontSize: 13, fontWeight: '800' },
  other: { paddingHorizontal: 4, paddingVertical: 7 },
  otherT: { color: C.mut, fontSize: 13, fontWeight: '700' },
  left: { color: C.accText, fontWeight: '700' },
  ns: { color: '#8a5a00', fontWeight: '700' },
  dayCard: { borderWidth: 1, borderColor: C.line, borderRadius: 16, paddingHorizontal: 14, paddingTop: 14, paddingBottom: 6, backgroundColor: '#fff' },
  dayHead: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingBottom: 6 },
  dayT: { fontSize: 17, fontWeight: '800', color: C.ink },
  dayN: { fontSize: 15, fontWeight: '700', color: C.accText },
  mode: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  modeT: { fontSize: 13, color: C.mut, fontWeight: '600' },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 13 },
  rowLine: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: C.line },
  time: { width: 54, fontSize: 16, fontWeight: '800', color: C.ink, fontVariant: ['tabular-nums'] },
  vr: { width: StyleSheet.hairlineWidth, alignSelf: 'stretch', backgroundColor: C.line },
  main: { fontSize: 15, fontWeight: '700', color: C.ink },
  sub: { fontSize: 13, color: C.mut },
  strike: { textDecorationLine: 'line-through' },
  row2: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 10 },
  band: { backgroundColor: C.soft, borderRadius: 10, paddingHorizontal: 12, marginVertical: 4 },
  bandT: { flex: 1, fontSize: 14, color: C.mut, fontWeight: '600' },
  unblock: { fontSize: 13, fontWeight: '800', color: C.accText },
  empty: { fontSize: 14, color: C.mut, textAlign: 'center', paddingVertical: 22, lineHeight: 21 },
});
