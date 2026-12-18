import Ionicons from '@expo/vector-icons/Ionicons';
import { colors as C, readyText, type Job } from '@matgim/core';
import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { run } from '@/features/notify';

/** 10분 단위로 올림 */
const up10 = (t: number) => Math.ceil(t / 600000) * 600000;
const at = (days: number, h: number, m = 0) => {
  const d = new Date();
  d.setDate(d.getDate() + days);
  d.setHours(h, m, 0, 0);
  return d.getTime();
};

type Opt = { label: string; t: number };
function options(job: Job): Opt[] {
  const now = Date.now();
  const o: Opt[] = [];
  if (job.readyBy) o.push({ label: '30분 늦어져요', t: up10(Math.max(new Date(job.readyBy).getTime(), now) + 30 * 60000) });
  o.push({ label: '30분 뒤', t: up10(now + 30 * 60000) }, { label: '1시간 뒤', t: up10(now + 60 * 60000) }, { label: '2시간 뒤', t: up10(now + 120 * 60000) });
  if (at(0, 18) - now > 60 * 60000) o.push({ label: '오늘 18:00', t: at(0, 18) });
  o.push({ label: '내일 12:00', t: at(1, 12) }, { label: '내일 18:00', t: at(1, 18) }, { label: '모레 18:00', t: at(2, 18) });
  return o;
}

/** 사장님이 손님에게 "언제쯤 다 돼요"를 알려 준다. 손님 앱에 진행 막대와 알림으로 보인다. */
export function ReadyPicker({ job, onSet }: { job: Job; onSet: (iso: string | null) => Promise<void> }) {
  const [open, setOpen] = useState(!job.readyBy && job.stage >= 1);
  const set = (iso: string | null) => run(async () => {
    await onSet(iso);
    setOpen(false);
  });
  return (
    <View style={s.box}>
      <Pressable style={s.head} onPress={() => setOpen((v) => !v)} accessibilityRole="button" accessibilityState={{ expanded: open }}>
        <Ionicons name="alarm-outline" size={18} color={C.accText} />
        <View style={{ flex: 1, gap: 1 }}>
          <Text style={s.k}>완료 예정</Text>
          <Text style={[s.v, !job.readyBy && s.vOff]}>{job.readyBy ? readyText(job.readyBy) : '아직 안 알렸어요'}</Text>
        </View>
        <Text style={s.edit}>{open ? '닫기' : job.readyBy ? '바꾸기' : '알리기'}</Text>
      </Pressable>
      {open ? (
        <View style={s.body}>
          <Text style={s.hint}>손님 앱에 남은 시간과 진행 막대로 보여요. 바꾸면 손님에게 알려요.</Text>
          <View style={s.chips}>
            {options(job).map((o) => (
              <Pressable key={o.label} onPress={() => set(new Date(o.t).toISOString())} style={({ pressed }) => [s.chip, pressed && s.chipOn]} accessibilityRole="button" accessibilityLabel={`${o.label}, ${readyText(new Date(o.t).toISOString())}`}>
                <Text style={s.chipT}>{o.label}</Text>
                <Text style={s.chipS}>{readyText(new Date(o.t).toISOString())}</Text>
              </Pressable>
            ))}
          </View>
          {job.readyBy ? (
            <Pressable onPress={() => set(null)} accessibilityRole="button" style={s.clear}>
              <Text style={s.clearT}>예정 시간 지우기</Text>
            </Pressable>
          ) : null}
        </View>
      ) : null}
    </View>
  );
}

const s = StyleSheet.create({
  box: { borderWidth: 1, borderColor: C.line, borderRadius: 14, backgroundColor: '#fff', overflow: 'hidden' },
  head: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 14, paddingVertical: 12 },
  k: { fontSize: 12, color: C.mut },
  v: { fontSize: 15, fontWeight: '800', color: C.ink },
  vOff: { color: C.mut, fontWeight: '600' },
  edit: { fontSize: 13, fontWeight: '700', color: C.accText },
  body: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: C.line, padding: 12, gap: 10 },
  hint: { fontSize: 12, color: C.mut, lineHeight: 17 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  chip: { borderWidth: 1, borderColor: C.line, borderRadius: 10, paddingHorizontal: 10, paddingVertical: 7, minWidth: 92, backgroundColor: '#fff' },
  chipOn: { borderColor: C.acc, backgroundColor: C.accSoft },
  chipT: { fontSize: 13, fontWeight: '700', color: C.ink },
  chipS: { fontSize: 11, color: C.mut, marginTop: 1 },
  clear: { alignSelf: 'flex-start', paddingVertical: 4 },
  clearT: { fontSize: 13, color: C.mut, textDecorationLine: 'underline' },
});
