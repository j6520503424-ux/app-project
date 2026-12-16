import Ionicons from '@expo/vector-icons/Ionicons';
import { Card, colors as C, industryOf, pendingExtra, Pill, totalOf, won, type IndustryId, type Job } from '@matgim/core';
import { router } from 'expo-router';
import { Image, StyleSheet, Text, View } from 'react-native';

export function stageTone(j: Job): 'acc' | 'warn' | 'ok' | 'mut' | 'dark' {
  if (pendingExtra(j)) return 'warn';
  if (j.stage === 4) return 'mut';
  if (j.stage === 3) return 'ok';
  return 'acc';
}

export const stageText = (j: Job, st: readonly string[]) =>
  pendingExtra(j) ? '손님 동의 대기' : j.stage === 0 ? '접수 · 사진 전' : j.stage === 3 ? '결제 대기' : st[j.stage];

/** 맡은 일 한 줄: 사진 · 맡긴 것 · 작업 · 단계 점 */
export function JobCard({ job, industry }: { job: Job; industry: IndustryId }) {
  const st = industryOf(industry).stages;
  const wait = pendingExtra(job);
  const thumb = job.photos.find((p) => p.kind === 'before') ?? job.photos[0];
  return (
    <Card onPress={() => router.push({ pathname: '/job/[id]', params: { id: job.id } })} label={`${job.item} ${job.service} ${stageText(job, st)}`} style={s.card}>
      <View style={s.row}>
        {thumb ? (
          <Image source={{ uri: thumb.uri }} style={s.thumb} accessibilityIgnoresInvertColors />
        ) : (
          <View style={[s.thumb, s.noThumb]}>
            <Ionicons name="camera-outline" size={22} color={C.mut} />
          </View>
        )}
        <View style={s.main}>
          <View style={s.top}>
            <Text style={s.item} numberOfLines={1}>
              {job.item || job.service}
            </Text>
            {wait || job.stage === 0 || job.stage === 3 ? <Pill text={stageText(job, st)} tone={stageTone(job)} /> : null}
          </View>
          <Text style={s.svc} numberOfLines={1}>
            {job.service} · {won(totalOf(job))}
          </Text>
        </View>
      </View>
      <Dots stage={job.stage} names={st.slice(1)} />
    </Card>
  );
}

/** 단계 점 4개 (맡음 → 작업 → 완료 → 인도). 접수(0)는 첫 점 전 */
export function Dots({ stage, names }: { stage: number; names: readonly string[] }) {
  return (
    <View style={s.dots} accessibilityLabel={`${names.length}단계 중 ${Math.max(stage, 0)}단계`}>
      {names.map((n, i) => {
        const at = i + 1;
        const done = stage > at || stage === 4;
        const now = stage === at && stage !== 4;
        return (
          <View key={n} style={s.dot}>
            <View style={s.track}>
              <View style={[s.line, i === 0 && s.hide, (done || now) && s.lineOn]} />
              <View style={[s.circle, done && s.cDone, now && s.cNow]}>{done ? <Ionicons name="checkmark" size={9} color="#fff" /> : null}</View>
              <View style={[s.line, i === names.length - 1 && s.hide, done && s.lineOn]} />
            </View>
            <Text style={[s.name, (done || now) && s.nameOn, now && s.nameNow]} numberOfLines={1}>
              {n}
            </Text>
          </View>
        );
      })}
    </View>
  );
}

const s = StyleSheet.create({
  card: { backgroundColor: C.soft, borderColor: C.soft, gap: 10 },
  row: { flexDirection: 'row', gap: 12, alignItems: 'center' },
  thumb: { width: 64, height: 48, borderRadius: 10, backgroundColor: '#e9e9ee' },
  noThumb: { alignItems: 'center', justifyContent: 'center' },
  main: { flex: 1, gap: 2 },
  top: { flexDirection: 'row', alignItems: 'center', gap: 8, justifyContent: 'space-between' },
  item: { fontSize: 16, fontWeight: '800', color: C.ink, flexShrink: 1 },
  svc: { fontSize: 13, color: C.mut },
  dots: { flexDirection: 'row' },
  dot: { flex: 1, alignItems: 'center', gap: 3 },
  track: { flexDirection: 'row', alignItems: 'center', alignSelf: 'stretch' },
  line: { flex: 1, height: 2, backgroundColor: '#dcdde2' },
  lineOn: { backgroundColor: C.acc },
  hide: { opacity: 0 },
  circle: { width: 14, height: 14, borderRadius: 7, borderWidth: 2, borderColor: '#c9cbd1', backgroundColor: '#fff', alignItems: 'center', justifyContent: 'center' },
  cDone: { backgroundColor: C.acc, borderColor: C.acc },
  cNow: { borderColor: C.acc, borderWidth: 4 },
  name: { fontSize: 11, color: '#9a9da5' },
  nameOn: { color: C.mut },
  nameNow: { color: C.accText, fontWeight: '700' },
});
