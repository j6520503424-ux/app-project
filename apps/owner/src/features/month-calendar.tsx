import Ionicons from '@expo/vector-icons/Ionicons';
import { colors as C, dayBlocked, hoursOn, isActive, useBiz, ymd } from '@matgim/core';
import { Pressable, StyleSheet, Text, View } from 'react-native';

const WD = ['월', '화', '수', '목', '금', '토', '일'];
const pad = (n: number) => String(n).padStart(2, '0');

/** 'YYYY-MM' 달력. 예약 있는 날은 점, 오늘은 주황 동그라미, 고른 날은 테두리. */
export function MonthCalendar({ month, onMonth, value, onChange, min, max }: {
  month: string;
  onMonth: (m: string) => void;
  value: string;
  onChange: (d: string) => void;
  min: string;
  max: string;
}) {
  const { bookings, profile } = useBiz();
  const today = ymd(new Date());
  const [y, m] = month.split('-').map(Number);
  const first = new Date(y, m - 1, 1);
  const lead = (first.getDay() + 6) % 7;
  const days = new Date(y, m, 0).getDate();
  const cells: (string | null)[] = [...Array(lead).fill(null), ...Array.from({ length: days }, (_, i) => `${month}-${pad(i + 1)}`)];
  while (cells.length % 7) cells.push(null);
  const shift = (k: number) => {
    const d = new Date(y, m - 1 + k, 1);
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}`;
  };
  const canPrev = shift(-1) >= min.slice(0, 7);
  const canNext = shift(1) <= max.slice(0, 7);

  return (
    <View style={s.card}>
      <View style={s.head}>
        <Pressable disabled={!canPrev} onPress={() => onMonth(shift(-1))} accessibilityRole="button" accessibilityLabel="지난달" hitSlop={10} style={!canPrev && s.dim}>
          <Ionicons name="chevron-back" size={20} color={C.ink} />
        </Pressable>
        <Text style={s.title}>
          {y}년 {m}월
        </Text>
        <Pressable disabled={!canNext} onPress={() => onMonth(shift(1))} accessibilityRole="button" accessibilityLabel="다음 달" hitSlop={10} style={!canNext && s.dim}>
          <Ionicons name="chevron-forward" size={20} color={C.ink} />
        </Pressable>
      </View>
      <View style={s.row}>
        {WD.map((w, i) => (
          <Text key={w} style={[s.wd, i === 6 && { color: C.danger }]}>
            {w}
          </Text>
        ))}
      </View>
      {Array.from({ length: cells.length / 7 }, (_, r) => (
        <View key={r} style={s.row}>
          {cells.slice(r * 7, r * 7 + 7).map((d, i) => {
            if (!d) return <View key={i} style={s.cell} />;
            const n = bookings.filter((b) => b.date === d && isActive(b)).length;
            const off = !hoursOn(profile, d);
            const blocked = !!dayBlocked(profile, d);
            const out = d < min || d > max;
            const isT = d === today;
            const on = d === value;
            return (
              <Pressable
                key={d}
                disabled={out}
                onPress={() => onChange(d)}
                style={s.cell}
                accessibilityRole="button"
                accessibilityState={{ selected: on, disabled: out }}
                accessibilityLabel={`${m}월 ${Number(d.slice(8))}일 ${off ? '쉬는 날' : blocked ? '막은 날' : n ? `예약 ${n}건` : '예약 없음'}`}>
                <View style={[s.num, isT && s.today, on && !isT && s.sel]}>
                  <Text style={[s.numT, (out || off) && s.mutT, i === 6 && !isT && !out && { color: C.danger }, blocked && s.strike, isT && { color: '#fff' }]}>{Number(d.slice(8))}</Text>
                </View>
                {off ? <Text style={s.sub}>휴무</Text> : n && !out ? <View style={[s.dot, n > 2 && s.dotMany]} /> : <View style={s.dotGap} />}
              </Pressable>
            );
          })}
        </View>
      ))}
    </View>
  );
}

const s = StyleSheet.create({
  card: { borderWidth: 1, borderColor: C.line, borderRadius: 16, paddingHorizontal: 8, paddingTop: 12, paddingBottom: 6, backgroundColor: '#fff' },
  head: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 8, marginBottom: 8 },
  title: { fontSize: 17, fontWeight: '800', color: C.ink },
  dim: { opacity: 0.25 },
  row: { flexDirection: 'row' },
  wd: { flex: 1, textAlign: 'center', fontSize: 12, color: C.mut, fontWeight: '600', paddingVertical: 4 },
  cell: { flex: 1, alignItems: 'center', paddingVertical: 2, minHeight: 42 },
  num: { width: 32, height: 32, borderRadius: 16, alignItems: 'center', justifyContent: 'center' },
  today: { backgroundColor: C.acc },
  sel: { borderWidth: 1.5, borderColor: C.ink },
  numT: { fontSize: 15, fontWeight: '600', color: C.ink },
  mutT: { color: '#b4b6bd' },
  strike: { textDecorationLine: 'line-through', color: '#9a9da5' },
  sub: { fontSize: 9, color: '#9a9da5', marginTop: 1 },
  dot: { width: 5, height: 5, borderRadius: 3, backgroundColor: C.acc, marginTop: 3 },
  dotMany: { width: 12 },
  dotGap: { height: 8 },
});
