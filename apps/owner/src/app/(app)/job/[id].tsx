import {
  approvedExtras, Btn, Card, colors as C, H, industryOf, maskKrPhone, Note, pct, pendingExtra, Pill, Row, Screen, totalOf, useAuth, useBiz, useJob, won,
  type Extra, type PhotoKind,
} from '@matgim/core';
import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Image, StyleSheet, Text, View } from 'react-native';

import { Bar } from '@/features/job-card';
import { run } from '@/features/notify';
import { PhotoGrid } from '@/features/photo-grid';
import { pickPhotos } from '@/features/photos';

const hm = (iso: string) => new Date(iso).toLocaleString('ko-KR', { month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit' });
const md = (iso: string) => new Date(iso).toLocaleDateString('ko-KR', { month: 'long', day: 'numeric', weekday: 'short' });

export default function JobDetail() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const job = useJob(id);
  const { shop, advance, addPhotos, answerExtra, markPaid } = useBiz();
  const { auth } = useAuth();
  const [busy, setBusy] = useState(false);
  if (!job || !shop) return <Screen title="맡은 일" onBack={() => router.back()}><Note>찾을 수 없는 일이에요.</Note></Screen>;

  const ind = industryOf(shop.industry);
  const st = ind.stages;
  const wait = pendingExtra(job);
  const before = job.photos.filter((p) => p.kind === 'before');
  const after = job.photos.filter((p) => p.kind === 'after');
  const total = totalOf(job);

  const add = (kind: PhotoKind) => async () => {
    const uris = await pickPhotos('camera');
    if (uris.length) await run(() => addPhotos(job.id, kind, uris));
  };
  const go = async () => {
    setBusy(true);
    await run(() => advance(job.id));
    setBusy(false);
  };

  const primary =
    job.stage === 0 ? (
      <Btn label={`손님에게 ${st[1]} 기록 보내기`} onPress={go} busy={busy} disabled={!before.length} />
    ) : job.stage === 1 ? (
      <Btn label={`${st[2]} 시작 알리기`} onPress={go} busy={busy} />
    ) : job.stage === 2 ? (
      <Btn label={`${st[3]} 알림 + 결제 요청 ${won(total)}`} onPress={go} busy={busy} disabled={!!wait} />
    ) : null;

  return (
    <Screen
      title={job.item || job.service}
      onBack={() => router.back()}
      footer={
        primary || job.stage === 3 ? (
          <>
            {primary}
            {job.stage === 0 && !before.length ? <Note>맡을 때 사진을 1장 이상 찍어야 보낼 수 있어요.</Note> : null}
            {job.stage === 2 && wait ? <Note>추가 작업 요청에 손님이 답하면 완료할 수 있어요.</Note> : null}
            {job.stage === 3 ? (
              auth.demo ? (
                <Btn label="시연: 손님이 결제함" kind="line" onPress={() => run(() => markPaid(job.id))} />
              ) : (
                <Note>손님이 받은 링크에서 결제하면 바로 알려 드려요.</Note>
              )
            ) : null}
          </>
        ) : undefined
      }>
      <View style={s.stageRow}>
        <Pill text={wait ? '손님 동의 대기' : job.stage === 0 ? '접수 · 사진 전' : job.stage === 3 ? '결제 대기' : st[job.stage]} tone={wait ? 'warn' : job.stage === 4 ? 'mut' : 'acc'} />
        <Text style={s.stageN}>
          {job.stage + 1}/5 단계
        </Text>
      </View>
      <Bar stage={job.stage} />
      <View style={s.stageNames}>
        {st.map((n, i) => (
          <Text key={n} style={[s.stageName, i === job.stage && s.stageNameOn]} numberOfLines={1}>
            {n}
          </Text>
        ))}
      </View>

      <Card>
        <Row k="손님" v={maskKrPhone(job.customerPhone)} />
        <Row k="작업" v={job.service} />
        <Row k="기본 금액" v={won(job.basePrice)} />
        {approvedExtras(job) ? <Row k="추가 (손님 동의)" v={`+ ${won(approvedExtras(job))}`} tone="acc" /> : null}
        <View style={s.hr} />
        <Row k="합계" v={won(total)} strong />
      </Card>

      {job.stage === 0 ? (
        <>
          <H sub={`꼭 찍을 곳: ${ind.checks.join(' · ')}`}>맡을 때 사진</H>
          <PhotoGrid photos={before} onAdd={add('before')} addLabel="사진 찍기" />
          <Btn label="앨범에서 고르기" kind="ghost" onPress={async () => { const u = await pickPhotos('library'); if (u.length) await run(() => addPhotos(job.id, 'before', u)); }} />
        </>
      ) : null}

      {job.note ? (
        <Card tone="soft">
          <Text style={s.noteK}>맡을 때 이미 있던 것</Text>
          <Text style={s.noteV}>{job.note}</Text>
        </Card>
      ) : null}

      {job.stage === 1 || job.stage === 2 ? (
        <Card tone="acc">
          <Text style={s.exT}>하다 보니 일이 더 생겼나요?</Text>
          <Text style={s.exB}>사진과 금액을 보내면 손님이 문자 인증으로 동의해요. 동의한 금액만 결제에 붙어요.</Text>
          <Btn
            label="추가 작업 동의 요청"
            kind="line"
            disabled={!!wait}
            onPress={() => router.push({ pathname: '/job/extra', params: { id: job.id } })}
          />
        </Card>
      ) : null}

      {job.extras.length ? (
        <>
          <H>추가 작업</H>
          {job.extras.map((x) => (
            <ExtraCard key={x.id} x={x} demo={auth.demo} onAnswer={(ok) => run(() => answerExtra(job.id, x.id, ok))} />
          ))}
        </>
      ) : null}

      {job.stage === 2 || after.length ? (
        <>
          <H sub="완료 알림과 함께 손님에게 가요.">완료 사진</H>
          <PhotoGrid photos={after} onAdd={job.stage === 2 ? add('after') : undefined} addLabel="사진 찍기" />
        </>
      ) : null}

      {job.stage >= 1 && before.length ? (
        <>
          <H>맡을 때 사진</H>
          <PhotoGrid photos={before} />
        </>
      ) : null}

      {job.payment ? (
        <Card tone="dark">
          <Text style={s.payK}>입금 예정 · {md(job.payment.payoutOn)}</Text>
          <Text style={s.payV}>{won(job.payment.payout)}</Text>
          <Text style={s.payS}>
            결제 {won(job.payment.total)} − 맡김 수수료 {pct(job.payment.rate)} {won(job.payment.fee)} → {shop.bankAccount.bank} {shop.bankAccount.account.slice(-4).padStart(8, '*')}
          </Text>
        </Card>
      ) : null}

      <H sub="손님 화면에도 똑같이 남아요. 지울 수 없어요.">기록</H>
      <Card tone="soft">
        {[...job.events].reverse().map((e, i) => (
          <View key={i} style={s.ev}>
            <Text style={s.evT}>{hm(e.at)}</Text>
            <Text style={s.evX}>{e.text}</Text>
          </View>
        ))}
      </Card>
    </Screen>
  );
}

function ExtraCard({ x, demo, onAnswer }: { x: Extra; demo: boolean; onAnswer: (ok: boolean) => void }) {
  return (
    <Card>
      <View style={s.exHead}>
        <Text style={s.exTitle}>{x.title}</Text>
        <Pill
          text={x.status === 'pending' ? '동의 대기' : x.status === 'approved' ? '손님 동의' : '손님 거절'}
          tone={x.status === 'pending' ? 'warn' : x.status === 'approved' ? 'ok' : 'mut'}
        />
      </View>
      <Text style={s.exAmt}>+ {won(x.amount)}</Text>
      <Text style={s.exWhy}>{x.reason}</Text>
      {x.photoUri ? <Image source={{ uri: x.photoUri }} style={s.exPh} accessibilityLabel="추가 작업 근거 사진" /> : null}
      {x.alt ? <Text style={s.exAlt}>거절하면: {x.alt}</Text> : null}
      {x.status === 'pending' && demo ? (
        <View style={s.demoRow}>
          <Btn label="시연: 손님 동의" kind="line" onPress={() => onAnswer(true)} style={{ flex: 1 }} />
          <Btn label="시연: 손님 거절" kind="line" onPress={() => onAnswer(false)} style={{ flex: 1 }} />
        </View>
      ) : null}
    </Card>
  );
}

const s = StyleSheet.create({
  stageRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  stageN: { fontSize: 13, color: C.mut },
  stageNames: { flexDirection: 'row', gap: 4, marginTop: -6 },
  stageName: { flex: 1, fontSize: 11, color: C.mut, textAlign: 'center' },
  stageNameOn: { color: C.accText, fontWeight: '700' },
  hr: { height: StyleSheet.hairlineWidth, backgroundColor: C.line, marginVertical: 4 },
  noteK: { fontSize: 13, color: C.mut },
  noteV: { fontSize: 15, color: C.ink, lineHeight: 22 },
  exT: { fontSize: 16, fontWeight: '800', color: C.ink },
  exB: { fontSize: 14, color: C.ink, lineHeight: 20 },
  exHead: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8 },
  exTitle: { fontSize: 16, fontWeight: '700', color: C.ink, flexShrink: 1 },
  exAmt: { fontSize: 18, fontWeight: '800', color: C.accText },
  exWhy: { fontSize: 14, color: C.ink, lineHeight: 20 },
  exPh: { width: 120, height: 120, borderRadius: 12, backgroundColor: C.soft },
  exAlt: { fontSize: 13, color: C.mut },
  demoRow: { flexDirection: 'row', gap: 8, marginTop: 4 },
  payK: { fontSize: 13, color: '#c9cbd1' },
  payV: { fontSize: 26, fontWeight: '800', color: '#fff' },
  payS: { fontSize: 13, color: '#c9cbd1', lineHeight: 19 },
  ev: { flexDirection: 'row', gap: 10, paddingVertical: 4 },
  evT: { fontSize: 12, color: C.mut, width: 92 },
  evX: { flex: 1, fontSize: 14, color: C.ink, lineHeight: 20 },
});
