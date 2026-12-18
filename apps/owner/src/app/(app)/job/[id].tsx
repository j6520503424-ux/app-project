import Ionicons from '@expo/vector-icons/Ionicons';
import { noteLabel, remindBlock,
  approvedExtras, Btn, canDropWalkIn, Card, refundLeft, colors as C, commas, customerHistory, dateLabel, industryOf, maskKrPhone, Note, paidOf, pct, pendingExtra, Pill, Screen, totalOf, useAuth, useBiz, useJob, won,
  type Extra, type PhotoKind,
} from '@matgim/core';
import { router, useLocalSearchParams } from 'expo-router';
import { useState, type ComponentProps } from 'react';
import { Image, Pressable, StyleSheet, Text, View } from 'react-native';

import { Dots, stageText, stageTone } from '@/features/job-card';
import { confirmAsk, run, toast } from '@/features/notify';
import { PhotoGrid } from '@/features/photo-grid';
import { ReadyPicker } from '@/features/ready-picker';
import { RefundPanel } from '@/features/refund-panel';
import { useViewer } from '@/features/viewer';
import { pickPhotos } from '@/features/photos';

type IconName = ComponentProps<typeof Ionicons>['name'];
type Tab = 'before' | 'extra' | 'after';
const hm = (iso: string) => new Date(iso).toLocaleTimeString('ko-KR', { hour: '2-digit', minute: '2-digit', hour12: false });
const mdhm = (iso: string) => new Date(iso).toLocaleString('ko-KR', { month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit', hour12: false });
const md = (iso: string) => new Date(iso).toLocaleDateString('ko-KR', { month: 'long', day: 'numeric', weekday: 'short' });

export default function JobDetail() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const job = useJob(id);
  const { shop, bookings, jobs, advance, addPhotos, answerExtra, markPaid, dropWalkIn, remindPay, closeOffline, withdrawExtra, setReady, refresh } = useBiz();
  const { auth } = useAuth();
  const [busy, setBusy] = useState(false);
  const [tab, setTab] = useState<Tab | null>(null);
  if (!job || !shop) return <Screen title="작업 상세" onBack={() => router.back()}><Note>찾을 수 없는 일이에요.</Note></Screen>;

  const ind = industryOf(shop.industry);
  const st = ind.stages;
  const wait = pendingExtra(job);
  const before = job.photos.filter((p) => p.kind === 'before');
  const after = job.photos.filter((p) => p.kind === 'after');
  const extraPhotos = [
    ...job.photos.filter((p) => p.kind === 'extra'),
    ...job.extras.filter((x) => x.photoUri).map((x) => ({ id: x.id, uri: x.photoUri as string, kind: 'extra' as const, at: x.requestedAt })),
  ];
  const total = totalOf(job);
  const booking = job.bookingId ? bookings.find((b) => b.id === job.bookingId) : undefined;
  const visits = customerHistory(job.customerPhone, bookings, jobs).visits;
  const shown: Tab = tab ?? (job.stage >= 2 && (after.length || job.stage === 2) ? 'after' : 'before');
  const canExtra = job.stage === 1 || job.stage === 2;

  const add = (kind: PhotoKind, from: 'camera' | 'library' = 'camera') => async () => {
    const uris = await pickPhotos(from);
    if (uris.length) await run(() => addPhotos(job.id, kind, uris));
  };
  const go = async () => {
    setBusy(true);
    const from = job.stage;
    const ok = await run(() => advance(job.id));
    setBusy(false);
    if (!ok) return;
    if (from === 0) toast(`${st[1]} 기록을 손님에게 보냈어요`, '맡을 때 사진이 손님 앱에 도착했어요.');
    else if (from === 1) toast(`${st[2]} 시작을 알렸어요`);
    else if (from === 2) toast('완료 알림과 결제 요청을 보냈어요', `${won(total)} · 손님이 결제하면 바로 알려 드려요.`, 'done');
  };

  const primary =
    job.stage === 0 ? (
      <Btn label={`${st[1]} 기록 보내기`} onPress={go} busy={busy} disabled={!before.length} style={s.flex} />
    ) : job.stage === 1 ? (
      <Btn label={`${st[2]} 시작 알리기`} onPress={go} busy={busy} style={s.flex} />
    ) : job.stage === 2 ? (
      <Btn label={`완료 알리기 · ${won(total)}`} onPress={go} busy={busy} disabled={!!wait || !after.length} style={s.flex} />
    ) : job.stage === 3 && auth.demo ? (
      <Btn label="시연: 손님이 결제함" kind="line" onPress={() => run(() => markPaid(job.id))} style={s.flex} />
    ) : null;

  // 다음에 할 일 (기록 맨 아래 빈 동그라미)
  const nextText = wait
    ? '손님 답 기다리는 중'
    : job.stage === 0
      ? `맡을 때 사진 찍고 ${st[1]} 기록 보내기`
      : job.stage === 1
        ? `${st[2]} 시작 알리기`
        : job.stage === 2
          ? '완료 사진 찍고 완료 알리기'
          : job.stage === 3
            ? job.payReminds
              ? `손님 결제 기다리는 중 · 결제 요청 다시 보냄 ${job.payReminds}번`
              : '손님 결제 기다리는 중'
            : null;

  return (
    <Screen
      onRefresh={refresh}
      title="작업 상세"
      onBack={() => router.back()}
      footer={
        primary || canExtra || (job.stage === 3 && !job.offlineAt) ? (
          <>
            <View style={s.footRow}>
              {canExtra ? (
                <Btn
                  label="+ 추가 작업"
                  kind="line"
                  disabled={!!wait}
                  onPress={() => router.push({ pathname: '/job/extra', params: { id: job.id } })}
                  style={primary ? { flex: 0.75 } : s.flex}
                />
              ) : null}
              {primary}
            </View>
            {job.stage === 0 && !before.length ? <Note>맡을 때 사진을 1장 이상 찍어야 보낼 수 있어요.</Note> : null}
            {job.stage === 2 && wait ? <Note>추가 작업 요청에 손님이 답하면 완료할 수 있어요. 답을 기다리기 어려우면 요청을 거둘 수 있어요.</Note> : null}
            {job.stage === 2 && !wait && !after.length ? <Note>완료 사진을 1장 이상 찍어야 완료를 알릴 수 있어요. 손님이 결제 전에 확인해요.</Note> : null}
            {job.stage === 3 && !job.payment && !job.offlineAt ? (
              <View style={s.footRow}>
                <Btn label="결제 다시 요청" kind="line" disabled={!!remindBlock(job)} onPress={() => run(async () => { await remindPay(job.id); toast('결제 요청을 다시 보냈어요'); })} style={s.flex} />
                <Btn
                  label="직접 받았어요"
                  kind="ghost"
                  onPress={() =>
                    run(async () => {
                      const ok = await confirmAsk(
                        '맡김 밖에서 받은 것으로 닫을까요?',
                        `현금·가게 카드 단말기 등으로 ${won(total)}을 받았을 때만 닫아 주세요. 맡김 수수료는 없고, 이 일은 단골·후기·손님 포인트에 들어가지 않아요. 닫으면 손님 앱의 결제 버튼도 사라져요.`,
                        '닫기',
                      );
                      if (!ok) return;
                      await closeOffline(job.id);
                      toast('맡김 밖에서 받은 것으로 닫았어요');
                    })
                  }
                  style={s.flex}
                />
              </View>
            ) : null}
            {job.stage === 3 && !job.payment && !job.offlineAt ? (
              <Note>{remindBlock(job) || '손님이 받은 링크에서 결제하면 바로 알려 드려요. 결제가 늦으면 결제 요청을 다시 보낼 수 있어요.'}</Note>
            ) : null}
          </>
        ) : undefined
      }>
      <View style={s.titleRow}>
        <Text style={s.title} accessibilityRole="header" numberOfLines={2}>
          {job.item || job.service}
        </Text>
        <Pill text={stageText(job, st)} tone={stageTone(job)} />
      </View>
      <Dots stage={job.stage} names={st.slice(1)} />

      <View style={s.panel}>
        <Prop icon="construct-outline" k="작업" v={job.service} />
        <Prop
          icon="cash-outline"
          k="금액"
          v={won(total)}
          sub={approvedExtras(job) ? `기본 ${won(job.basePrice)} + 추가 ${won(approvedExtras(job))} (손님 동의)` : undefined}
          strong
        />
        <Prop
          icon="person-outline"
          k="손님"
          v={maskKrPhone(job.customerPhone)}
          tag={visits > 1 ? `${visits}번 방문` : '처음 손님'}
          onPress={() => router.push({ pathname: '/customer/[phone]', params: { phone: job.customerPhone } })}
        />
        {job.quoteId ? (
          <Prop icon="document-text-outline" k="견적" v="손님이 견적을 수락했어요" sub="금액은 견적 합계로 정해져 있어요" onPress={() => router.push({ pathname: '/quote/[id]', params: { id: job.quoteId! } })} />
        ) : (
          <Prop icon="calendar-outline" k="예약" v={booking ? `${dateLabel(booking.date, true)} ${booking.time}` : job.walkIn ? '예약 없이 옴 · 손님이 가게 QR로 접수' : '예약 없이 옴'} />
        )}
        <Prop icon="time-outline" k="맡은 시간" v={mdhm(job.createdAt)} last={!job.note} />
        {job.note ? <Prop icon="alert-circle-outline" k={noteLabel(job)} v={job.note} last /> : null}
      </View>
      {job.stage <= 2 ? <ReadyPicker job={job} onSet={async (iso) => { await setReady(job.id, iso); toast(iso ? '손님에게 완료 예정 시간을 알렸어요' : '완료 예정 시간을 지웠어요'); }} /> : null}
      {canDropWalkIn(job) ? (
        <Btn
          label="잘못 들어온 접수 지우기"
          kind="ghost"
          onPress={() =>
            run(async () => {
              if (!(await confirmAsk('이 접수를 지울까요?', '손님 앱에서도 접수가 사라져요. 맡기 전(사진을 찍기 전)에만 지울 수 있어요.', '지우기'))) return;
              await dropWalkIn(job.id);
              router.back();
            })
          }
        />
      ) : null}

      <View style={s.panel}>
        <View style={s.tabs} accessibilityRole="tablist">
          {(
            [
              ['before', `맡을 때 ${before.length}`],
              ['extra', `추가 ${extraPhotos.length}`],
              ['after', `완료 ${after.length}`],
            ] as const
          ).map(([v, label]) => (
            <Pressable key={v} onPress={() => setTab(v)} accessibilityRole="tab" accessibilityState={{ selected: shown === v }} style={[s.tab, shown === v && s.tabOn]}>
              <Text style={[s.tabT, shown === v && s.tabTOn]}>{label}</Text>
            </Pressable>
          ))}
        </View>
        <View style={s.tabBody}>
          {shown === 'before' ? (
            <>
              {job.stage === 0 ? <Text style={s.hint}>꼭 찍을 곳: {ind.checks.join(' · ')}</Text> : null}
              <PhotoGrid photos={before} onAdd={job.stage === 0 ? add('before') : undefined} addLabel="사진 찍기" />
              {job.stage === 0 ? <Btn label="앨범에서 고르기" kind="ghost" onPress={add('before', 'library')} /> : null}
              {!before.length && job.stage > 0 ? <Text style={s.hint}>맡을 때 사진이 없어요.</Text> : null}
            </>
          ) : shown === 'extra' ? (
            extraPhotos.length ? (
              <PhotoGrid photos={extraPhotos} />
            ) : (
              <Text style={s.hint}>{canExtra ? '추가 작업을 물어볼 때 찍은 사진이 여기 모여요.' : '추가 작업 사진이 없어요.'}</Text>
            )
          ) : (
            <>
              {job.stage === 2 ? <Text style={s.hint}>완료 알림과 함께 손님에게 가요.</Text> : null}
              <PhotoGrid photos={after} onAdd={job.stage === 2 ? add('after') : undefined} addLabel="사진 찍기" />
              {!after.length && job.stage !== 2 ? <Text style={s.hint}>{job.stage < 2 ? '작업이 끝나면 찍어요.' : '완료 사진이 없어요.'}</Text> : null}
            </>
          )}
        </View>
      </View>

      {job.extras.length ? (
        <>
          <Text style={s.h}>추가 작업</Text>
          {job.extras.map((x) => (
            <ExtraCard
              key={x.id}
              x={x}
              demo={auth.demo}
              onAnswer={(ok) => run(() => answerExtra(job.id, x.id, ok))}
              onWithdraw={() =>
                run(async () => {
                  if (await confirmAsk('추가 작업 요청을 거둘까요?', `${x.title} +${won(x.amount)} 요청을 거둬요. 손님 앱에는 '가게가 거둔 요청'으로 보여요.`, '거두기')) {
                    await withdrawExtra(job.id, x.id);
                    toast('추가 작업 요청을 거뒀어요');
                  }
                })
              }
            />
          ))}
        </>
      ) : null}

      {job.payment ? (
        <Card tone="dark">
          <Text style={s.payK}>입금 예정 · {md(job.payment.payoutOn)}</Text>
          <Text style={s.payV}>{won(job.payment.payout)}</Text>
          {job.payment.refunded ? (
            <Text style={s.ptNoteT}>
              환불 {won(job.payment.refunded)} · 남은 결제 {won(refundLeft(job.payment))} (환불분은 정산에서 따로 빼요)
            </Text>
          ) : null}
          <Text style={s.payS}>
            결제 {won(job.payment.total)} − 수수료 {pct(job.payment.rate)} (카드 포함) {won(job.payment.fee)} → {shop.bankAccount.bank} {shop.bankAccount.account.slice(-4).padStart(8, '*')}
          </Text>
          {job.payment.usedPoints ? (
            <View style={s.ptNote}>
              <Text style={s.ptNoteT}>
                손님 결제 {won(paidOf(job.payment))} + 맡김 포인트 {commas(job.payment.usedPoints)}P
              </Text>
              <Text style={s.payS}>포인트로 낸 {won(job.payment.usedPoints)}은 맡김이 채워서 같이 입금해요. 사장님 입금액은 줄지 않아요.</Text>
            </View>
          ) : null}
        </Card>
      ) : null}
      {job.payment ? <RefundPanel job={job} demo={auth.demo} /> : null}
      {job.offlineAt ? (
        <Card>
          <Text style={s.h}>맡김 밖에서 결제받음</Text>
          <Text style={s.offT}>{md(job.offlineAt)}에 닫았어요. 맡김 수수료·정산이 없고, 단골·후기·포인트에 들어가지 않아요.</Text>
        </Card>
      ) : null}

      <View style={s.logHead}>
        <Text style={s.h}>작업 기록</Text>
        <Text style={s.logSub}>손님 화면에도 똑같이 남아요</Text>
      </View>
      <View style={s.log}>
        {job.events.map((e, i) => (
          <View key={i} style={s.ev}>
            <View style={s.evRail}>
              <View style={s.evDot}>
                <Ionicons name="checkmark" size={10} color="#fff" />
              </View>
              {i < job.events.length - 1 || nextText ? <View style={s.evLine} /> : null}
            </View>
            <Text style={s.evT}>{hm(e.at)}</Text>
            <Text style={s.evX}>{e.text}</Text>
          </View>
        ))}
        {nextText ? (
          <View style={[s.ev, s.evNext]}>
            <View style={s.evRail}>
              <View style={s.evOpen} />
            </View>
            <Text style={s.evT}>다음</Text>
            <Text style={[s.evX, s.evNextT]}>{nextText}</Text>
          </View>
        ) : null}
      </View>
    </Screen>
  );
}

function Prop({ icon, k, v, sub, tag, strong, last, onPress }: { icon: IconName; k: string; v: string; sub?: string; tag?: string; strong?: boolean; last?: boolean; onPress?: () => void }) {
  return (
    <Pressable disabled={!onPress} onPress={onPress} style={[s.prop, !last && s.propLine]} accessibilityRole={onPress ? 'button' : undefined}>
      <Ionicons name={icon} size={17} color={C.mut} />
      <Text style={s.propK}>{k}</Text>
      <View style={s.propV}>
        <View style={s.propVRow}>
          <Text style={[s.propVT, strong && s.propStrong]}>{v}</Text>
          {tag ? (
            <View style={s.tag}>
              <Text style={s.tagT}>{tag}</Text>
            </View>
          ) : null}
        </View>
        {sub ? <Text style={s.propSub}>{sub}</Text> : null}
      </View>
      {onPress ? <Ionicons name="chevron-forward" size={16} color={C.mut} /> : null}
    </Pressable>
  );
}

function ExtraCard({ x, demo, onAnswer, onWithdraw }: { x: Extra; demo: boolean; onAnswer: (ok: boolean) => void; onWithdraw: () => void }) {
  const viewer = useViewer();
  return (
    <View style={[s.extra, x.status === 'pending' && s.extraWait]}>
      <View style={s.exRow}>
        {x.photoUri ? (
          <Pressable onPress={() => viewer.open([x.photoUri as string])} accessibilityRole="imagebutton" accessibilityLabel="추가 작업 근거 사진 크게 보기">
            <Image source={{ uri: x.photoUri }} style={s.exPh} />
          </Pressable>
        ) : null}
        {viewer.node}
        <View style={{ flex: 1, gap: 2 }}>
          <View style={s.exHead}>
            <Text style={s.exTitle} numberOfLines={1}>
              {x.title}
            </Text>
            <Pill
              text={x.status === 'pending' ? '동의 대기' : x.status === 'approved' ? '손님 동의' : x.status === 'withdrawn' ? '요청 거둠' : '손님 거절'}
              tone={x.status === 'pending' ? 'warn' : x.status === 'approved' ? 'ok' : 'mut'}
            />
          </View>
          <Text style={[s.exAmt, (x.status === 'withdrawn' || x.status === 'declined') && s.exOff]}>+ {won(x.amount)}</Text>
          <Text style={s.exWhy}>{x.reason}</Text>
          {x.alt && x.status === 'pending' ? <Text style={s.exAlt}>거절하면: {x.alt}</Text> : null}
        </View>
      </View>
      {x.status === 'pending' ? <Btn label="요청 거두기" kind="ghost" onPress={onWithdraw} /> : null}
      {x.status === 'pending' && demo ? (
        <View style={s.demoRow}>
          <Btn label="시연: 손님 동의" kind="line" onPress={() => onAnswer(true)} style={s.flex} />
          <Btn label="시연: 손님 거절" kind="line" onPress={() => onAnswer(false)} style={s.flex} />
        </View>
      ) : null}
    </View>
  );
}

const s = StyleSheet.create({
  flex: { flex: 1 },
  offT: { fontSize: 13, color: C.mut, lineHeight: 19 },
  exOff: { color: C.mut, textDecorationLine: 'line-through' },
  footRow: { flexDirection: 'row', gap: 8 },
  titleRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10 },
  title: { flex: 1, fontSize: 22, fontWeight: '800', color: C.ink, letterSpacing: -0.4 },
  panel: { borderWidth: 1, borderColor: C.line, borderRadius: 14, backgroundColor: '#fff', overflow: 'hidden' },
  prop: { flexDirection: 'row', alignItems: 'flex-start', gap: 10, paddingHorizontal: 14, paddingVertical: 11 },
  propLine: { borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: C.line },
  propK: { width: 74, fontSize: 14, color: C.mut, lineHeight: 18 },
  propV: { flex: 1, gap: 2 },
  propVRow: { flexDirection: 'row', alignItems: 'center', gap: 6, flexWrap: 'wrap' },
  propVT: { fontSize: 14, color: C.ink, fontWeight: '600', lineHeight: 18 },
  propStrong: { fontWeight: '800', fontSize: 15 },
  propSub: { fontSize: 12, color: C.accText },
  tag: { backgroundColor: '#e4f6f5', borderRadius: 6, paddingHorizontal: 6, paddingVertical: 2 },
  tagT: { fontSize: 11, fontWeight: '700', color: '#0b7f7e' },
  tabs: { flexDirection: 'row', borderBottomWidth: 1, borderBottomColor: C.line },
  tab: { flex: 1, alignItems: 'center', paddingVertical: 11, borderBottomWidth: 2, borderBottomColor: 'transparent', marginBottom: -1 },
  tabOn: { borderBottomColor: C.acc },
  tabT: { fontSize: 14, color: C.mut, fontWeight: '600' },
  tabTOn: { color: C.accText, fontWeight: '800' },
  tabBody: { padding: 12, gap: 10 },
  hint: { fontSize: 13, color: C.mut, lineHeight: 19 },
  h: { fontSize: 16, fontWeight: '800', color: C.ink },
  extra: { borderWidth: 1, borderColor: C.line, borderRadius: 14, padding: 12, gap: 8, backgroundColor: '#fff' },
  extraWait: { borderColor: '#f0d27a', backgroundColor: '#fffcf0' },
  exRow: { flexDirection: 'row', gap: 12 },
  exHead: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8 },
  exTitle: { fontSize: 15, fontWeight: '700', color: C.ink, flexShrink: 1 },
  exAmt: { fontSize: 17, fontWeight: '800', color: C.accText },
  exWhy: { fontSize: 13, color: C.ink, lineHeight: 19 },
  exPh: { width: 72, height: 72, borderRadius: 10, backgroundColor: C.soft },
  exAlt: { fontSize: 12, color: C.mut },
  demoRow: { flexDirection: 'row', gap: 8 },
  payK: { fontSize: 13, color: '#c9cbd1' },
  payV: { fontSize: 26, fontWeight: '800', color: '#fff' },
  payS: { fontSize: 13, color: '#c9cbd1', lineHeight: 19 },
  ptNote: { marginTop: 10, paddingTop: 10, borderTopWidth: 1, borderTopColor: 'rgba(255,255,255,0.14)', gap: 2 },
  ptNoteT: { fontSize: 14, fontWeight: '700', color: '#fff' },
  logHead: { flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between' },
  logSub: { fontSize: 12, color: C.mut },
  log: { borderWidth: 1, borderColor: C.line, borderRadius: 14, paddingHorizontal: 14, paddingVertical: 10, backgroundColor: '#fff' },
  ev: { flexDirection: 'row', gap: 10, minHeight: 34 },
  evRail: { width: 16, alignItems: 'center' },
  evDot: { width: 16, height: 16, borderRadius: 8, backgroundColor: '#0ea5a4', alignItems: 'center', justifyContent: 'center', marginTop: 1 },
  evOpen: { width: 16, height: 16, borderRadius: 8, borderWidth: 2, borderColor: C.acc, backgroundColor: '#fff', marginTop: 1 },
  evLine: { flex: 1, width: 2, backgroundColor: '#dfe7e7', marginVertical: 2 },
  evT: { width: 42, fontSize: 12, color: C.mut, lineHeight: 18 },
  evX: { flex: 1, fontSize: 14, color: C.ink, lineHeight: 18, paddingBottom: 10 },
  evNext: { backgroundColor: C.accSoft, borderRadius: 10, marginHorizontal: -8, paddingHorizontal: 8, paddingTop: 6, minHeight: 0 },
  evNextT: { color: C.accText, fontWeight: '700', paddingBottom: 6 },
});
