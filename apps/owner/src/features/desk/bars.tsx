import { colors as C, won } from '@matgim/core';
import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

/** 웹에서 react-native-web이 넘겨주는 hover 상태 (RN 타입엔 없음). */
export type Hov = { pressed: boolean; hovered?: boolean };

export type Bar = { key: string; label: string; long: string; value: number; count: number; strong?: boolean };

/** 12,000 → 1.2만 · 350,000 → 35만 */
export const shortWon = (v: number) => (v >= 10000 ? `${Math.round(v / 1000) / 10}만` : v ? `${v.toLocaleString('ko-KR')}` : '0');

/** 깔끔한 눈금 최댓값 (1·2·5 단위) */
function niceMax(v: number) {
  if (v <= 0) return 10000;
  const p = Math.pow(10, Math.floor(Math.log10(v)));
  const m = [1, 2, 2.5, 5, 10].find((x) => x * p >= v) ?? 10;
  return m * p;
}

/** 하루 매출 막대. 한 가지 값이라 범례 없이, 마우스를 올리면 그날 금액·건수가 뜬다. */
export function Bars({ data, height = 168 }: { data: Bar[]; height?: number }) {
  const [hover, setHover] = useState<number | null>(null);
  const max = niceMax(Math.max(...data.map((d) => d.value)));
  return (
    <View style={{ flexDirection: 'row', gap: 10 }}>
      <View style={[s.axis, { height }]}>
        <Text style={s.axisT}>{shortWon(max)}</Text>
        <Text style={s.axisT}>{shortWon(max / 2)}</Text>
        <Text style={s.axisT}>0</Text>
      </View>
      <View style={{ flex: 1 }}>
        <View style={{ height }}>
          {[0, 0.5, 1].map((f) => (
            <View key={f} style={[s.grid, { top: f * height }, f === 1 && s.base]} />
          ))}
          <View style={s.cols}>
            {data.map((d, i) => {
              const h = d.value ? Math.max(4, (d.value / max) * height) : 0;
              const on = hover === i;
              return (
                <Pressable
                  key={d.key}
                  onHoverIn={() => setHover(i)}
                  onHoverOut={() => setHover((x) => (x === i ? null : x))}
                  onPressIn={() => setHover(i)}
                  style={s.col}
                  accessibilityRole="text"
                  accessibilityLabel={`${d.long} ${won(d.value)} ${d.count}건`}>
                  {on ? (
                    <View style={[s.tip, { bottom: h + 8 }]} pointerEvents="none">
                      <Text style={s.tipK}>{d.long}</Text>
                      <Text style={s.tipV}>{won(d.value)}</Text>
                      <Text style={s.tipK}>결제 {d.count}건</Text>
                    </View>
                  ) : null}
                  <View style={[s.bar, { height: h }, on && s.barOn]} />
                </Pressable>
              );
            })}
          </View>
        </View>
        <View style={s.labels}>
          {data.map((d) => (
            <Text key={d.key} style={[s.label, d.strong && s.labelOn]} numberOfLines={1}>
              {d.label}
            </Text>
          ))}
        </View>
      </View>
    </View>
  );
}

const s = StyleSheet.create({
  axis: { justifyContent: 'space-between', alignItems: 'flex-end', width: 34, marginTop: -7, marginBottom: -7 },
  axisT: { fontSize: 11, color: C.mut },
  grid: { position: 'absolute', left: 0, right: 0, height: 1, backgroundColor: '#efeff2' },
  base: { backgroundColor: '#d9d9de' },
  cols: { ...StyleSheet.absoluteFill, flexDirection: 'row', alignItems: 'flex-end', gap: 6 },
  col: { flex: 1, height: '100%', justifyContent: 'flex-end', alignItems: 'center' },
  bar: { width: '100%', maxWidth: 28, backgroundColor: C.acc, borderTopLeftRadius: 4, borderTopRightRadius: 4 },
  barOn: { backgroundColor: C.accText },
  tip: { position: 'absolute', zIndex: 2, backgroundColor: C.ink, borderRadius: 8, paddingHorizontal: 10, paddingVertical: 6, alignItems: 'center', minWidth: 96 },
  tipK: { fontSize: 11, color: '#c9cbd1' },
  tipV: { fontSize: 14, fontWeight: '800', color: '#fff' },
  labels: { flexDirection: 'row', gap: 6, marginTop: 6 },
  label: { flex: 1, textAlign: 'center', fontSize: 11, color: C.mut },
  labelOn: { color: C.ink, fontWeight: '800' },
});
