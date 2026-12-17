import { BOOKING_LABEL, colors as C, dayGrid, toHm, totalSeats, useBiz, WALKIN_HOLD, type Booking } from '@matgim/core';
import { router } from 'expo-router';
import { Pressable, StyleSheet, Text, View } from 'react-native';

/**
 * 하루 시간표. 줄 = 시간 칸, 세로 칸(lane) = 같은 시간에 받는 자리.
 * 작업 시간만큼 길게 그리고, 쉬는 시간·막은 시간은 회색으로.
 * 빈 칸을 누르면 그 시간 막기로, 예약을 누르면 예약 화면으로 간다.
 */
export function DayTimeline({ date, onBooking, onEmpty }: { date: string; onBooking: (b: Booking) => void; onEmpty: (time: string) => void }) {
  const { profile, busy } = useBiz();
  const g = dayGrid(profile, date, busy);
  if (!g) return null;
  const rowH = g.slot === 15 ? 22 : g.slot === 30 ? 32 : 52;
  const y = (m: number) => ((m - g.start) / g.slot) * rowH;
  const height = g.rows.length * rowH;

  // 이어진 막음·쉬는 시간은 한 번만 글씨를 쓴다
  const bands: { top: number; h: number; text: string; kind: 'break' | 'block' }[] = [];
  for (const r of g.rows) {
    if (r.kind !== 'break' && r.kind !== 'block') continue;
    const text = r.kind === 'break' ? '쉬는 시간' : `막음 · ${r.block?.reason || '예약 안 받음'}`;
    const last = bands[bands.length - 1];
    if (last && last.text === text && Math.round(last.top + last.h) === Math.round(y(r.m))) last.h += rowH;
    else bands.push({ top: y(r.m), h: rowH, text, kind: r.kind });
  }

  return (
    <View style={s.wrap} accessibilityLabel="하루 시간표">
      <View style={[s.times, { height }]}>
        {g.rows.map((r) =>
          r.m % 60 === 0 || g.slot === 60 ? (
            <Text key={r.m} style={[s.tl, { top: y(r.m) - 7 }]}>
              {r.time}
            </Text>
          ) : null,
        )}
      </View>
      <View style={[s.grid, { height }]}>
        {g.rows.map((r) => {
          const free = r.kind === 'open' && r.used < totalSeats(profile.booking);
          return (
            <Pressable
              key={r.m}
              disabled={r.kind !== 'open'}
              onPress={() => onEmpty(r.time)}
              accessibilityRole="button"
              accessibilityLabel={`${r.time} ${free ? `빈 자리 ${totalSeats(profile.booking) - r.used}` : '꽉 참'} · 눌러서 이 시간 막기`}
              style={[s.row, { top: y(r.m), height: rowH }, r.kind === 'past' && s.past, r.m % 60 === 0 && s.hourLine]}
            />
          );
        })}
        {bands.map((b, i) => (
          <View key={i} pointerEvents="none" style={[s.band, b.kind === 'block' ? s.block : s.brk, { top: b.top, height: b.h }]}>
            <Text style={s.bandT} numberOfLines={1}>
              {b.text}
            </Text>
          </View>
        ))}
        {g.items.map((it) => {
          const b = it.b;
          const pending = b.status === 'requested' || it.at === 'proposed';
          const original = b.status === 'proposed' && it.at === 'main';
          const h = Math.max(y(it.end) - y(it.start) - 3, rowH - 3);
          const walk = b.id.startsWith(WALKIN_HOLD);
          const lab = walk ? 'QR 현장 접수' : original ? '바꾸는 중' : it.at === 'proposed' ? '바꿀 시간' : BOOKING_LABEL[b.status].text;
          return (
            <View key={b.id + it.at} style={[s.lane, { top: y(it.start) + 1, height: h, left: `${(it.lane * 100) / g.lanes}%`, width: `${100 / g.lanes}%` }]}>
              <Pressable
                onPress={() => (walk && b.jobId ? router.push({ pathname: '/job/[id]', params: { id: b.jobId } }) : onBooking(b))}
                accessibilityRole="button"
                accessibilityLabel={`${toHm(it.start)}부터 ${toHm(it.end)}까지 ${b.item} ${b.service} ${lab}`}
                style={[
                  s.item,
                  b.status === 'confirmed' && s.conf,
                  pending && s.pend,
                  original && s.orig,
                  b.status === 'done' && s.done,
                  b.status === 'noshow' && s.noshow,
                ]}>
                <Text style={[s.it, b.status === 'noshow' && s.strike]} numberOfLines={1}>
                  {toHm(it.start)} {b.item.split(' · ')[0]}
                </Text>
                {h > 34 ? (
                  <Text style={s.is} numberOfLines={h > 60 ? 2 : 1}>
                    {b.service}
                  </Text>
                ) : null}
                {h > 52 || (pending && h > 34) || original ? (
                  <Text style={[s.tag, pending && { color: '#8a5a00' }]} numberOfLines={1}>
                    {lab}
                  </Text>
                ) : null}
              </Pressable>
            </View>
          );
        })}
        {g.nowM >= g.start && g.nowM <= g.start + g.rows.length * g.slot ? (
          <View pointerEvents="none" style={[s.now, { top: y(g.nowM) }]}>
            <View style={s.nowDot} />
          </View>
        ) : null}
      </View>
    </View>
  );
}

const s = StyleSheet.create({
  wrap: { flexDirection: 'row', borderWidth: 1, borderColor: C.line, borderRadius: 16, paddingVertical: 10, paddingRight: 6, backgroundColor: '#fff' },
  times: { width: 50, position: 'relative' },
  tl: { position: 'absolute', right: 8, fontSize: 11, color: C.mut, fontWeight: '600' },
  grid: { flex: 1, position: 'relative', borderLeftWidth: 1, borderLeftColor: C.line },
  row: { position: 'absolute', left: 0, right: 0, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: '#efeff2' },
  hourLine: { borderTopColor: '#dcdde2', borderTopWidth: 1 },
  past: { backgroundColor: '#fafafb' },
  band: { position: 'absolute', left: 0, right: 0, justifyContent: 'center', paddingHorizontal: 10 },
  brk: { backgroundColor: '#f1f1f4' },
  block: { backgroundColor: '#ececf0', borderLeftWidth: 3, borderLeftColor: '#9a9da5' },
  bandT: { fontSize: 12, color: C.mut, fontWeight: '700' },
  lane: { position: 'absolute', paddingHorizontal: 2 },
  item: { flex: 1, borderRadius: 8, paddingHorizontal: 7, paddingVertical: 3, backgroundColor: C.soft, overflow: 'hidden', borderLeftWidth: 3, borderLeftColor: '#c9cbd1' },
  conf: { backgroundColor: C.accSoft, borderLeftColor: C.acc },
  pend: { backgroundColor: '#fffbea', borderLeftColor: '#e6a700', borderStyle: 'dashed', borderWidth: 1, borderColor: '#e6c35c' },
  orig: { backgroundColor: '#fff', borderStyle: 'dashed', borderWidth: 1, borderColor: '#c9cbd1' },
  done: { backgroundColor: '#e7f6ec', borderLeftColor: '#1f9d55' },
  noshow: { backgroundColor: '#f6f6f8', borderLeftColor: '#c9cbd1', opacity: 0.7 },
  it: { fontSize: 12, fontWeight: '800', color: C.ink },
  is: { fontSize: 11, color: C.mut },
  tag: { fontSize: 10, fontWeight: '700', color: C.accText },
  strike: { textDecorationLine: 'line-through' },
  now: { position: 'absolute', left: -4, right: 0, height: 2, backgroundColor: C.danger },
  nowDot: { position: 'absolute', left: -2, top: -3, width: 8, height: 8, borderRadius: 4, backgroundColor: C.danger },
});
