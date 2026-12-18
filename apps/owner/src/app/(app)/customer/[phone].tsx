import Ionicons from '@expo/vector-icons/Ionicons';
import {
  BOOKING_LABEL, Btn, Card, colors as C, dateLabel, Field, fromYmd, H, industryOf, isActive, maskKrPhone, Note, Pill, Screen, useBiz, won, type Booking, type Job,
} from '@matgim/core';
import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { custTags, customersOf } from '@/features/customers';
import { stageText, stageTone } from '@/features/job-card';
import { run, toast } from '@/features/notify';
import { ReviewCard } from '@/features/review-card';

type Line = { key: string; at: string; title: string; sub: string; pill: { text: string; tone: 'acc' | 'warn' | 'ok' | 'mut' | 'dark' }; go: () => void };
const md = (iso: string) => new Date(iso).toLocaleDateString('ko-KR', { year: '2-digit', month: 'numeric', day: 'numeric' });

/** 손님 한 명: 맡긴 기록·예약·후기·메모 */
export default function CustomerDetail() {
  const { phone } = useLocalSearchParams<{ phone: string }>();
  const { shop, bookings, jobs, reviews, notes, saveNote } = useBiz();
  const [memo, setMemo] = useState<string | null>(null);
  if (!shop) return null;
  const c = customersOf(bookings, jobs, reviews, notes).find((x) => x.phone === phone);
  if (!c)
    return (
      <Screen title="손님" onBack={() => router.back()}>
        <Note>이 손님 기록을 찾을 수 없어요.</Note>
      </Screen>
    );
  const st = industryOf(shop.industry).stages;
  const savedMemo = notes[c.phone] ?? '';
  const memoV = memo ?? savedMemo;
  const upcoming = bookings.filter((b) => b.customerPhone === c.phone && isActive(b)).sort((a, b) => (a.date + a.time).localeCompare(b.date + b.time));
  const jobLine = (j: Job): Line => ({
    key: j.id,
    at: j.createdAt,
    title: j.service,
    sub: `${md(j.createdAt)} · ${j.item.split(' · ')[0]}${j.payment ? ` · ${won(j.payment.total)}` : ''}`,
    pill: { text: stageText(j, st), tone: stageTone(j) },
    go: () => router.push({ pathname: '/job/[id]', params: { id: j.id } }),
  });
  const bookLine = (b: Booking): Line => ({
    key: b.id,
    at: fromYmd(b.date).toISOString(),
    title: b.service,
    sub: `${dateLabel(b.date, true)} ${b.time}${b.reason ? ` · ${b.reason}` : ''}`,
    pill: BOOKING_LABEL[b.status],
    go: () => router.push({ pathname: '/booking/[id]', params: { id: b.id } }),
  });
  const history = [
    ...jobs.filter((j) => j.customerPhone === c.phone).map(jobLine),
    ...bookings.filter((b) => b.customerPhone === c.phone && (b.status === 'noshow' || b.status === 'cancelled')).map(bookLine),
  ].sort((a, b) => b.at.localeCompare(a.at));
  const avg = c.reviews.length ? c.reviews.reduce((a, r) => a + r.rating, 0) / c.reviews.length : 0;

  return (
    <Screen title="손님 장부" onBack={() => router.back()}>
      <View style={s.head}>
        <View style={s.av}>
          <Ionicons name="person" size={24} color={C.accText} />
        </View>
        <View style={{ flex: 1, gap: 4 }}>
          <Text style={s.phone} accessibilityRole="header">
            {maskKrPhone(c.phone)}
          </Text>
          <View style={s.tags}>
            {custTags(c).map((t) => (
              <Pill key={t.text} text={t.text} tone={t.tone} />
            ))}
          </View>
          {c.item ? <Text style={s.item}>{c.item}</Text> : null}
        </View>
      </View>

      <View style={s.stats}>
        <Stat k="맡긴 횟수" v={`${c.visits}번`} />
        <Stat k="맡김 결제" v={won(c.spent)} />
        <Stat k="노쇼·취소" v={`${c.noshows} · ${c.cancels}`} warn={c.noshows > 0} />
        <Stat k="후기" v={c.reviews.length ? `★${avg.toFixed(1)}` : '없음'} />
      </View>

      <Field
        label="손님 메모 · 사장님만 봐요"
        value={memoV}
        onChangeText={setMemo}
        placeholder="예: 3열 매트 따로 털어 달라고 하심"
        maxLength={200}
        multiline
        style={{ minHeight: 70, textAlignVertical: 'top', paddingTop: 12 }}
      />
      {memo !== null && memo !== savedMemo ? (
        <Btn
          label="메모 저장"
          kind="line"
          onPress={() =>
            run(async () => {
              await saveNote(c.phone, memo);
              setMemo(null);
              toast('메모를 저장했어요');
            })
          }
        />
      ) : null}

      {upcoming.length ? (
        <>
          <H>다가오는 예약</H>
          <Lines lines={upcoming.map(bookLine)} />
        </>
      ) : null}

      <H sub={history.length ? `${history.length}건` : undefined}>지난 기록</H>
      {history.length ? (
        <Lines lines={history} />
      ) : (
        <Card tone="soft">
          <Text style={s.empty}>아직 맡긴 일이 없어요.</Text>
        </Card>
      )}

      {c.reviews.length ? (
        <>
          <H>이 손님이 쓴 후기</H>
          {c.reviews.map((r) => (
            <ReviewCard key={r.id} r={r} onPress={() => router.push({ pathname: '/review/[id]', params: { id: r.id } })} />
          ))}
        </>
      ) : null}
    </Screen>
  );
}

function Lines({ lines }: { lines: Line[] }) {
  return (
    <View style={s.list}>
      {lines.map((l, i) => (
        <Pressable key={l.key} onPress={l.go} style={({ pressed }) => [s.row, i > 0 && s.rowLine, pressed && { backgroundColor: C.soft }]} accessibilityRole="button">
          <View style={{ flex: 1, gap: 2 }}>
            <Text style={s.lt} numberOfLines={1}>
              {l.title}
            </Text>
            <Text style={s.ls} numberOfLines={1}>
              {l.sub}
            </Text>
          </View>
          <Pill text={l.pill.text} tone={l.pill.tone} />
          <Ionicons name="chevron-forward" size={16} color={C.mut} />
        </Pressable>
      ))}
    </View>
  );
}

function Stat({ k, v, warn }: { k: string; v: string; warn?: boolean }) {
  return (
    <View style={[s.stat, warn && { backgroundColor: '#fff3d6' }]}>
      <Text style={s.statK}>{k}</Text>
      <Text style={[s.statV, warn && { color: '#8a5a00' }]} numberOfLines={1}>
        {v}
      </Text>
    </View>
  );
}

const s = StyleSheet.create({
  head: { flexDirection: 'row', alignItems: 'center', gap: 14 },
  av: { width: 56, height: 56, borderRadius: 28, backgroundColor: C.accSoft, alignItems: 'center', justifyContent: 'center' },
  phone: { fontSize: 22, fontWeight: '800', color: C.ink, letterSpacing: -0.3 },
  tags: { flexDirection: 'row', gap: 6, flexWrap: 'wrap' },
  item: { fontSize: 14, color: C.mut },
  stats: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  stat: { flexGrow: 1, flexBasis: '45%', backgroundColor: C.soft, borderRadius: 14, padding: 12, gap: 4 },
  statK: { fontSize: 12, color: C.mut },
  statV: { fontSize: 18, fontWeight: '800', color: C.ink },
  list: { borderRadius: 16, borderWidth: 1, borderColor: C.line, overflow: 'hidden', backgroundColor: '#fff' },
  row: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 14, paddingVertical: 12 },
  rowLine: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: C.line },
  lt: { fontSize: 15, fontWeight: '700', color: C.ink },
  ls: { fontSize: 13, color: C.mut },
  empty: { fontSize: 15, color: C.mut, textAlign: 'center', paddingVertical: 8 },
});
