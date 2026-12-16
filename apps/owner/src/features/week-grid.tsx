import { addDaysYmd, colors as C, dayBlocked, dayGrid, hoursOn, isActive, toHm, toMin, useBiz, weekday, ymd, type Booking } from '@matgim/core';
import { Pressable, StyleSheet, Text, View } from 'react-native';

const HOUR = 40;

/** 월요일 (YYYY-MM-DD) */
export const mondayOf = (d: string) => {
  const w = (new Date(`${d}T00:00:00`).getDay() + 6) % 7;
  return addDaysYmd(d, -w);
};

/**
 * 한 주 시간표. 세로 칸 = 요일, 줄 = 시간.
 * 예약은 작업 시간만큼 길게, 쉬는 날·막은 시간·쉬는 시간은 회색으로.
 * 요일 머리를 누르면 그날 시간표로, 예약을 누르면 예약 화면으로.
 */
export function WeekGrid({ start, onBooking, onDay }: { start: string; onBooking: (b: Booking) => void; onDay: (d: string) => void }) {
  const { profile, bookings } = useBiz();
  const r = profile.booking;
  const days = Array.from({ length: 7 }, (_, i) => addDaysYmd(start, i));
  const today = ymd(new Date());
  const grids = days.map((d) => dayGrid(profile, d, bookings));

  // 보여줄 시간: 그 주 가장 이른 영업 시작 ~ 가장 늦은 마감 (예약이 밖에 있으면 넓힌다)
  let lo = 24 * 60;
  let hi = 0;
  days.forEach((d, i) => {
    const h = hoursOn(profile, d);
    if (h) {
      lo = Math.min(lo, h.open);
      hi = Math.max(hi, h.close);
    }
    for (const it of grids[i]?.items ?? []) {
      lo = Math.min(lo, it.start);
      hi = Math.max(hi, it.end);
    }
  });
  if (lo >= hi) {
    lo = 9 * 60;
    hi = 19 * 60;
  }
  lo = Math.floor(lo / 60) * 60;
  hi = Math.ceil(hi / 60) * 60;
  const y = (m: number) => ((m - lo) / 60) * HOUR;
  const height = y(hi);
  const hours = Array.from({ length: (hi - lo) / 60 + 1 }, (_, i) => lo + i * 60);
  const now = new Date();
  const nowM = now.getHours() * 60 + now.getMinutes();

  return (
    <View style={s.wrap} accessibilityLabel="한 주 시간표">
      <View style={s.headRow}>
        <View style={s.gutter} />
        {days.map((d) => {
          const off = !hoursOn(profile, d) || !!dayBlocked(profile, d);
          const n = bookings.filter((b) => b.date === d && isActive(b)).length;
          const isT = d === today;
          return (
            <Pressable key={d} style={s.head} onPress={() => onDay(d)} accessibilityRole="button" accessibilityLabel={`${d.slice(5).replace('-', '월 ')}일 ${weekday(d)}요일 ${off ? '쉬는 날' : `예약 ${n}건`} · 눌러서 그날 보기`}>
              <Text style={[s.hw, weekday(d) === '일' && { color: C.danger }, isT && s.hToday]}>{weekday(d)}</Text>
              <View style={[s.hnWrap, isT && s.hnToday]}>
                <Text style={[s.hn, isT && { color: '#fff' }, d < today && { color: '#b4b6bd' }]}>{Number(d.slice(8))}</Text>
              </View>
              <Text style={[s.hc, off && { color: C.mut }]}>{!hoursOn(profile, d) ? '휴무' : dayBlocked(profile, d) ? '막음' : n ? `${n}건` : ' '}</Text>
            </Pressable>
          );
        })}
      </View>
      <View style={[s.body, { height }]}>
        <View style={[s.gutter, { height }]}>
          {hours.slice(0, -1).map((m) => (
            <Text key={m} style={[s.tl, { top: y(m) - 6 }]}>
              {String(m / 60).padStart(2, '0')}
            </Text>
          ))}
        </View>
        {days.map((d, i) => {
          const h = hoursOn(profile, d);
          const whole = dayBlocked(profile, d);
          const g = grids[i];
          const bands: { top: number; h: number; kind: 'off' | 'block' | 'break'; text?: string }[] = [];
          if (!h) bands.push({ top: 0, h: height, kind: 'off', text: '휴무' });
          else {
            if (h.open > lo) bands.push({ top: 0, h: y(h.open), kind: 'off' });
            if (h.close < hi) bands.push({ top: y(h.close), h: height - y(h.close), kind: 'off' });
            if (whole) bands.push({ top: y(h.open), h: y(h.close) - y(h.open), kind: 'block', text: '막음' });
            else {
              for (const k of profile.blocks.filter((b) => b.date === d && b.from)) bands.push({ top: y(toMin(k.from)), h: y(toMin(k.to)) - y(toMin(k.from)), kind: 'block' });
              if (r.breakFrom && r.breakTo) bands.push({ top: y(toMin(r.breakFrom)), h: y(toMin(r.breakTo)) - y(toMin(r.breakFrom)), kind: 'break' });
            }
          }
          return (
            <View key={d} style={[s.col, { height }, d < today && s.colPast]}>
              {hours.slice(1, -1).map((m) => (
                <View key={m} style={[s.hr, { top: y(m) }]} />
              ))}
              {bands.map((b, k) => (
                <View key={k} pointerEvents="none" style={[s.band, s[b.kind], { top: b.top, height: b.h }]}>
                  {b.text ? <Text style={s.bandT}>{b.text}</Text> : null}
                </View>
              ))}
              {(g?.items ?? []).map((it) => {
                const b = it.b;
                const pending = b.status === 'requested' || it.at === 'proposed';
                const original = b.status === 'proposed' && it.at === 'main';
                const top = y(it.start) + 1;
                const hh = Math.max(y(it.end) - y(it.start) - 2, 14);
                // 실제로 시간이 겹치는 예약끼리만 비켜 놓는다
                const group = (g?.items ?? []).filter((o) => o.start < it.end && it.start < o.end);
                const lanes = group.length > 1 ? Math.max(...group.map((o) => o.lane)) - Math.min(...group.map((o) => o.lane)) + 1 : 1;
                const lane = group.length > 1 ? it.lane - Math.min(...group.map((o) => o.lane)) : 0;
                return (
                  <Pressable
                    key={b.id + it.at}
                    onPress={() => onBooking(b)}
                    accessibilityRole="button"
                    accessibilityLabel={`${weekday(d)}요일 ${toHm(it.start)} ${b.item} ${b.service}${pending ? ' 요청' : ''}`}
                    style={[
                      s.chip,
                      { top, height: hh, left: `${lane * 30}%`, width: `${100 - (lanes - 1) * 30}%`, zIndex: it.lane + 1 },
                      lanes > 1 && s.stack,
                      b.status === 'confirmed' && s.conf,
                      pending && s.pend,
                      original && s.orig,
                      b.status === 'done' && s.done,
                      b.status === 'noshow' && s.noshow,
                    ]}>
                    <Text style={[s.ct, b.status === 'noshow' && s.strike]} numberOfLines={1} ellipsizeMode="clip">
                      {b.item.split(' · ')[0]}
                    </Text>
                    {hh > 30 ? (
                      <Text style={s.cs} numberOfLines={1} ellipsizeMode="clip">
                        {b.service.split(' ')[0]}
                      </Text>
                    ) : null}
                    {hh > 46 ? (
                      <Text style={s.cs} numberOfLines={1} ellipsizeMode="clip">
                        {toHm(it.start)}
                      </Text>
                    ) : null}
                  </Pressable>
                );
              })}
              {d === today && nowM >= lo && nowM <= hi ? <View pointerEvents="none" style={[s.now, { top: y(nowM) }]} /> : null}
            </View>
          );
        })}
      </View>
    </View>
  );
}

const s = StyleSheet.create({
  wrap: { borderWidth: 1, borderColor: C.line, borderRadius: 14, backgroundColor: '#fff', paddingBottom: 8, overflow: 'hidden' },
  headRow: { flexDirection: 'row', borderBottomWidth: 1, borderBottomColor: C.line, paddingVertical: 6, backgroundColor: '#fbfbfc' },
  gutter: { width: 24, position: 'relative' },
  head: { flex: 1, alignItems: 'center', gap: 1 },
  hw: { fontSize: 11, color: C.mut, fontWeight: '600' },
  hToday: { color: C.accText },
  hnWrap: { width: 24, height: 24, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  hnToday: { backgroundColor: C.acc },
  hn: { fontSize: 14, fontWeight: '800', color: C.ink },
  hc: { fontSize: 10, color: C.accText, fontWeight: '700' },
  body: { flexDirection: 'row', marginTop: 8 },
  tl: { position: 'absolute', left: 4, fontSize: 10, color: '#9a9da5', fontWeight: '600' },
  col: { flex: 1, position: 'relative', borderLeftWidth: StyleSheet.hairlineWidth, borderLeftColor: '#e3e4e8' },
  colPast: { opacity: 0.55 },
  hr: { position: 'absolute', left: 0, right: 0, height: StyleSheet.hairlineWidth, backgroundColor: '#ececf0' },
  band: { position: 'absolute', left: 0, right: 0, alignItems: 'center', justifyContent: 'center' },
  off: { backgroundColor: '#f3f3f5' },
  block: { backgroundColor: '#e6e6eb', borderLeftWidth: 2, borderLeftColor: '#9a9da5' },
  break: { backgroundColor: '#f1f1f4' },
  bandT: { fontSize: 10, color: C.mut, fontWeight: '700' },
  chip: { position: 'absolute', borderRadius: 6, paddingHorizontal: 4, paddingVertical: 3, backgroundColor: C.soft, borderLeftWidth: 2, borderLeftColor: '#c9cbd1', overflow: 'hidden', marginHorizontal: 1 },
  conf: { backgroundColor: '#ffe6d6', borderLeftColor: C.acc },
  stack: { borderWidth: 1, borderColor: '#fff' },
  pend: { backgroundColor: '#fff6d6', borderLeftColor: '#e6a700', borderWidth: 1, borderStyle: 'dashed', borderColor: '#e6c35c' },
  orig: { backgroundColor: '#fff', borderWidth: 1, borderStyle: 'dashed', borderColor: '#c9cbd1' },
  done: { backgroundColor: '#e1f4e8', borderLeftColor: '#1f9d55' },
  noshow: { opacity: 0.6 },
  ct: { fontSize: 10.5, fontWeight: '800', color: C.ink, lineHeight: 13 },
  cs: { fontSize: 9.5, color: C.mut, lineHeight: 12 },
  strike: { textDecorationLine: 'line-through' },
  now: { position: 'absolute', left: 0, right: 0, height: 2, backgroundColor: C.danger },
});
