import { Card, colors as C, industryOf, maskKrPhone, pendingExtra, Pill, totalOf, won, type IndustryId, type Job } from '@matgim/core';
import { router } from 'expo-router';
import { StyleSheet, Text, View } from 'react-native';

export function stageTone(j: Job): 'acc' | 'warn' | 'ok' | 'mut' | 'dark' {
  if (pendingExtra(j)) return 'warn';
  if (j.stage === 4) return 'mut';
  if (j.stage === 3) return 'ok';
  return 'acc';
}

export function JobCard({ job, industry }: { job: Job; industry: IndustryId }) {
  const st = industryOf(industry).stages;
  const wait = pendingExtra(job);
  return (
    <Card onPress={() => router.push({ pathname: '/job/[id]', params: { id: job.id } })} label={`${job.item} ${job.service} ${st[job.stage]}`}>
      <View style={s.top}>
        <Pill text={wait ? '손님 동의 대기' : job.stage === 0 ? '접수 · 사진 전' : job.stage === 3 ? '결제 대기' : st[job.stage]} tone={stageTone(job)} />
        <Text style={s.time}>{new Date(job.createdAt).toLocaleTimeString('ko-KR', { hour: '2-digit', minute: '2-digit' })}</Text>
      </View>
      <Text style={s.item} numberOfLines={1}>
        {job.item || job.service}
      </Text>
      <Text style={s.svc} numberOfLines={1}>
        {job.service} · {maskKrPhone(job.customerPhone)}
      </Text>
      <View style={s.bottom}>
        <Bar stage={job.stage} />
        <Text style={s.amt}>{won(totalOf(job))}</Text>
      </View>
    </Card>
  );
}

export function Bar({ stage }: { stage: number }) {
  return (
    <View style={s.bar} accessibilityElementsHidden>
      {[0, 1, 2, 3, 4].map((i) => (
        <View key={i} style={[s.seg, i <= stage && s.segOn]} />
      ))}
    </View>
  );
}

const s = StyleSheet.create({
  top: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  time: { fontSize: 13, color: C.mut },
  item: { fontSize: 18, fontWeight: '800', color: C.ink },
  svc: { fontSize: 14, color: C.mut },
  bottom: { flexDirection: 'row', alignItems: 'center', gap: 12, marginTop: 4 },
  bar: { flex: 1, flexDirection: 'row', gap: 4 },
  seg: { flex: 1, height: 5, borderRadius: 3, backgroundColor: C.line },
  segOn: { backgroundColor: C.accText },
  amt: { fontSize: 16, fontWeight: '800', color: C.ink },
});
