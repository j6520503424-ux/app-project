import {
  addDaysYmd, BOOKING_LABEL, Btn, CANCEL_REASONS, Card, colors as C, customerHistory, dateLabel, DECLINE_REASONS, Field, H, leftText, maskKrPhone, Note, Pill,
  isPast, priceText, replyLeft, Row, Screen, slotsFor, useAuth, useBiz, whenText, ymd,
} from '@matgim/core';
import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import { CustomerBadges } from '@/features/booking-card';
import { confirmAsk, run, toast } from '@/features/notify';

type Mode = 'none' | 'decline' | 'propose' | 'cancel';
const PROPOSE_REASONS = ['그 시간은 마감 전이라 작업이 빠듯해요', '앞 작업이 길어질 것 같아요', '가게 사정이 생겼어요'];

export default function BookingDetail() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { bookings, busy: held, jobs, profile, notes, decideBooking, checkIn, demoAnswerProposal, saveNote, refresh } = useBiz();
  const { auth } = useAuth();
  const b = bookings.find((x) => x.id === id);
  const [mode, setMode] = useState<Mode>('none');
  const [reason, setReason] = useState('');
  const [own, setOwn] = useState('');
  const [pDay, setPDay] = useState(b?.date ?? ymd(new Date()));
  const [pTime, setPTime] = useState('');
  const [busy, setBusy] = useState(false);
  const [memo, setMemo] = useState<string | null>(null);
  if (!b) return <Screen title="예약" onBack={() => router.back()}><Note>찾을 수 없는 예약이에요.</Note></Screen>;

  const r = profile.booking;
  const l = BOOKING_LABEL[b.status];
  const act = async (fn: () => Promise<unknown>, back = true, msg?: string) => {
    setBusy(true);
    const ok = await run(fn);
    setBusy(false);
    if (ok && msg) toast(msg);
    if (ok && back) router.back();
  };
  const why = own.trim() || reason;
  const today = ymd(new Date());
  const days = Array.from({ length: r.days }, (_, i) => addDaysYmd(today, i));
  const slots = slotsFor(profile, pDay, held, { exceptId: b.id, minutes: b.minutes, seat: b.seat, drop: b.drop }).filter((x) => x.left > 0 && !(pDay === b.date && x.time === b.time));
  const hist = customerHistory(b.customerPhone, bookings, jobs, b.id);
  const left = replyLeft(b, r);
  const nowHm = new Date().toTimeString().slice(0, 5);
  const late = b.status === 'confirmed' && (b.date < today || (b.date === today && b.time < nowHm));
  const savedMemo = notes[b.customerPhone] ?? '';
  const memoV = memo ?? savedMemo;
  const reschedule = b.status === 'confirmed' || (b.status === 'proposed' && b.fromConfirmed);

  let footer: React.ReactNode;
  if (b.status === 'requested' && mode === 'none')
    footer = (
      <>
        <Btn label="수락하고 손님에게 확정 알림" onPress={() => act(() => decideBooking(b.id, { type: 'accept' }), true, '예약을 확정했어요 · 손님에게 알렸어요')} busy={busy} />
        <View style={s.row}>
          <Btn label="다른 시간 제안" kind="line" onPress={() => setMode('propose')} style={{ flex: 1 }} />
          <Btn label="거절" kind="line" onPress={() => setMode('decline')} style={{ flex: 1 }} />
        </View>
      </>
    );
  else if (mode === 'decline' || mode === 'cancel')
    footer = (
      <>
        <Btn
          label={mode === 'decline' ? '거절하고 손님에게 알리기' : '예약 취소하고 손님에게 알리기'}
          disabled={!why}
          busy={busy}
          onPress={() => act(() => decideBooking(b.id, { type: mode, reason: why }), true, mode === 'decline' ? '예약을 거절했어요 · 손님에게 알렸어요' : '예약을 취소했어요 · 손님에게 알렸어요')}
        />
        <Btn label="돌아가기" kind="ghost" onPress={() => setMode('none')} />
      </>
    );
  else if (mode === 'propose')
    footer = (
      <>
        <Btn
          label={pTime ? `${dateLabel(pDay, true)} ${pTime}로 바꾸자고 보내기` : '시간을 골라 주세요'}
          disabled={!pTime}
          busy={busy}
          onPress={() => act(() => decideBooking(b.id, { type: 'propose', date: pDay, time: pTime, reason: why || undefined }), true, '손님에게 다른 시간을 물어봤어요')}
        />
        <Btn label="돌아가기" kind="ghost" onPress={() => setMode('none')} />
      </>
    );
  else if (b.status === 'confirmed')
    footer = (
      <>
        <Btn
          label="손님 도착 · 접수"
          busy={busy}
          onPress={() =>
            act(async () => {
              const j = await checkIn(b.id);
              router.replace({ pathname: '/job/[id]', params: { id: j.id } });
            }, false)
          }
        />
        <Note>접수하면 맡은 일로 넘어가요. 맡을 때 사진만 찍으면 돼요.</Note>
      </>
    );
  else if (b.status === 'proposed' && b.fromConfirmed)
    footer = <Btn label="바꾸자는 말 거두기 · 원래 시간 그대로" kind="line" busy={busy} onPress={() => act(() => decideBooking(b.id, { type: 'withdraw' }), false, '원래 시간 그대로 뒀어요')} />;
  else if (b.status === 'done' && b.jobId) footer = <Btn label="맡은 일 보기" kind="line" onPress={() => router.replace({ pathname: '/job/[id]', params: { id: b.jobId! } })} />;

  return (
    <Screen onRefresh={refresh} title={b.item} onBack={() => router.back()} footer={footer}>
      <View style={s.head}>
        <Pill text={l.text} tone={l.tone} />
        <Text style={s.when}>
          {dateLabel(b.date)} {whenText(b)}
        </Text>
      </View>

      {left !== null ? (
        <Card tone={left < 30 ? 'acc' : 'soft'}>
          <Text style={[s.v, left < 30 && { color: C.danger, fontWeight: '700' }]}>⏱ {leftText(left)}</Text>
          <Text style={s.k}>{r.replyHours}시간 안에 답하지 않으면 자동으로 취소되고, 손님은 다른 가게를 찾을 수 있어요.</Text>
        </Card>
      ) : null}
      {late ? (
        <Card tone="acc">
          <Text style={s.v}>예약 시간이 지났어요. 손님이 왔으면 ‘도착 · 접수’, 안 왔으면 ‘노쇼 처리’를 눌러 주세요.</Text>
        </Card>
      ) : null}

      <Card>
        <Row k="작업" v={b.service} />
        <Row k="금액" v={priceText(b)} />
        <Row k="걸리는 시간" v={b.minutes ? `약 ${b.minutes}분` : '—'} tone="mut" />
        <Row k="예약한 때" v={new Date(b.createdAt).toLocaleString('ko-KR', { month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit' })} tone="mut" />
      </Card>
      {b.from ? <Note>“부터” 가격이라 상태를 보고 금액을 정해요. 더 드는 부분은 맡은 뒤 추가 작업 동의로 받아요.</Note> : null}
      {b.request ? (
        <Card tone="soft">
          <Text style={s.k}>손님 요청사항</Text>
          <Text style={s.v}>{b.request}</Text>
        </Card>
      ) : null}
      {b.reason && b.status !== 'confirmed' ? (
        <Card tone="soft">
          <Text style={s.k}>
            {b.status === 'declined' ? '거절 이유' : b.status === 'proposed' ? '바꾸자고 한 이유' : b.cancelledBy === 'auto' ? '자동 취소' : b.cancelledBy === 'customer' ? '손님이 취소한 이유' : '취소 이유'}
          </Text>
          <Text style={s.v}>{b.reason}</Text>
        </Card>
      ) : null}

      {b.status === 'proposed' && b.proposed ? (
        <Card tone="acc">
          <Text style={s.v}>
            {dateLabel(b.proposed.date)} {b.proposed.time}로 바꾸자고 보냈어요.{' '}
            {b.fromConfirmed ? '손님이 거절하면 원래 시간 그대로 확정이에요.' : '손님이 수락하면 확정돼요.'}
          </Text>
          {auth.demo ? (
            <View style={s.row}>
              <Btn label="시연: 손님 수락" kind="line" onPress={() => run(() => demoAnswerProposal(b.id, true))} style={{ flex: 1 }} />
              <Btn label="시연: 손님 거절" kind="line" onPress={() => run(() => demoAnswerProposal(b.id, false))} style={{ flex: 1 }} />
            </View>
          ) : null}
        </Card>
      ) : null}

      {b.status === 'confirmed' && (r.remindDayBefore || r.remindHourBefore) ? (
        <Note>
          손님 알림: {[r.remindDayBefore && '전날 저녁 7시', r.remindHourBefore && '1시간 전'].filter(Boolean).join(' · ')}에 예약 알림이 가요.
        </Note>
      ) : null}

      {mode === 'decline' || mode === 'cancel' ? (
        <>
          <H sub="손님에게 이 말이 그대로 가요.">{mode === 'decline' ? '거절 이유' : '취소 이유'}</H>
          <View style={s.wrap}>
            {(mode === 'decline' ? DECLINE_REASONS : CANCEL_REASONS).map((x) => (
              <Chip key={x} text={x} on={reason === x && !own.trim()} onPress={() => { setReason(x); setOwn(''); }} />
            ))}
          </View>
          <Field label="직접 쓰기 (선택)" value={own} onChangeText={setOwn} placeholder="예: 그날 기계 점검이 있어요" maxLength={60} />
          {mode === 'decline' ? <Note>거절보다 ‘다른 시간 제안’이 손님을 놓치지 않아요.</Note> : null}
        </>
      ) : null}

      {mode === 'propose' ? (
        <>
          <H sub={`${b.minutes ? `${b.minutes}분 작업이 들어갈 ` : ''}빈 시간만 보여요. ${reschedule ? '손님이 거절하면 원래 시간 그대로예요.' : '손님이 수락하면 바로 확정돼요.'}`}>
            언제로 바꿀까요?
          </H>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={s.wrapH}>
            {days.map((d) => (
              <Chip key={d} text={dateLabel(d, true)} on={pDay === d} onPress={() => { setPDay(d); setPTime(''); }} />
            ))}
          </ScrollView>
          {slots.length ? (
            <View style={s.wrap}>
              {slots.map((x) => (
                <Chip key={x.time} text={x.time} on={pTime === x.time} onPress={() => setPTime(x.time)} small />
              ))}
            </View>
          ) : (
            <Note>이 날은 빈 시간이 없어요.</Note>
          )}
          <Text style={s.k}>손님에게 보낼 말 (선택)</Text>
          <View style={s.wrap}>
            {PROPOSE_REASONS.map((x) => (
              <Chip key={x} text={x} on={reason === x && !own.trim()} onPress={() => { setReason(reason === x ? '' : x); setOwn(''); }} />
            ))}
          </View>
        </>
      ) : null}

      {mode === 'none' && (b.status === 'confirmed' || (b.status === 'proposed' && b.fromConfirmed)) ? (
        <View style={s.row}>
          {b.status === 'confirmed' ? <Btn label="시간 바꾸기" kind="ghost" onPress={() => { setMode('propose'); setReason(''); }} style={{ flex: 1 }} /> : null}
          {b.status === 'confirmed' && isPast(b.date, b.time) ? <Btn label="노쇼 처리" kind="ghost" onPress={async () => {
                if (await confirmAsk('노쇼로 처리할까요?', '손님 기록에 노쇼가 남고, 되돌릴 수 없어요.', '노쇼 처리')) act(() => decideBooking(b.id, { type: 'noshow' }), true, '노쇼로 처리했어요');
              }} style={{ flex: 1 }} /> : null}
          <Btn label="예약 취소" kind="ghost" onPress={() => { setMode('cancel'); setReason(''); }} style={{ flex: 1 }} />
        </View>
      ) : null}

      {mode === 'none' ? (
        <>
          <H>손님</H>
          <Card>
            <Pressable
              onPress={() => router.push({ pathname: '/customer/[phone]', params: { phone: b.customerPhone } })}
              style={s.custRow}
              accessibilityRole="button"
              accessibilityLabel="손님 장부 보기">
              <Text style={[s.v, { flex: 1 }]}>{maskKrPhone(b.customerPhone)}</Text>
              <Text style={s.custLink}>손님 장부 ›</Text>
            </Pressable>
            <CustomerBadges b={b} />
            {hist.lines.length ? (
              <View style={s.hist}>
                {hist.lines.slice(0, 5).map((x, i) => (
                  <Text key={i} style={[s.hl, x.tone === 'warn' && { color: '#8a5a00' }]}>
                    · {x.text}
                  </Text>
                ))}
              </View>
            ) : (
              <Text style={s.k}>이 가게는 처음이에요.</Text>
            )}
          </Card>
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
            <Btn label="메모 저장" kind="line" onPress={() => run(async () => { await saveNote(b.customerPhone, memo); setMemo(null); toast('메모를 저장했어요'); })} />
          ) : null}
        </>
      ) : null}
    </Screen>
  );
}

function Chip({ text, on, onPress, small }: { text: string; on: boolean; onPress: () => void; small?: boolean }) {
  return (
    <Pressable onPress={onPress} style={[s.chip, small && s.chipS, on && s.chipOn]} accessibilityRole="button" accessibilityState={{ selected: on }}>
      <Text style={[s.chipT, on && s.chipTOn]}>{text}</Text>
    </Pressable>
  );
}

const s = StyleSheet.create({
  custRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  custLink: { fontSize: 13, fontWeight: '700', color: C.accText },
  head: { alignItems: 'flex-start', gap: 8 },
  when: { fontSize: 20, fontWeight: '800', color: C.ink },
  row: { flexDirection: 'row', gap: 8 },
  k: { fontSize: 13, color: C.mut, lineHeight: 19 },
  v: { fontSize: 15, color: C.ink, lineHeight: 22 },
  hist: { gap: 4, marginTop: 4 },
  hl: { fontSize: 14, color: C.mut },
  wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  wrapH: { gap: 8, paddingRight: 8 },
  chip: { minHeight: 42, paddingHorizontal: 14, borderRadius: 12, borderWidth: 1.5, borderColor: C.line, justifyContent: 'center' },
  chipS: { width: '22.5%', paddingHorizontal: 0, alignItems: 'center' },
  chipOn: { borderColor: C.accText, backgroundColor: C.accSoft },
  chipT: { fontSize: 14, color: C.ink, fontWeight: '600' },
  chipTOn: { color: C.accText },
});
