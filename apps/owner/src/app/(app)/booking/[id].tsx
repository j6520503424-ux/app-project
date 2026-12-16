import {
  addDaysYmd, BOOKING_LABEL, Btn, CANCEL_REASONS, Card, colors as C, dateLabel, DECLINE_REASONS, Field, H, maskKrPhone, Note, Pill, priceText, Row, Screen, slotsFor,
  useAuth, useBiz, ymd,
} from '@matgim/core';
import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import { run } from '@/features/notify';

type Mode = 'none' | 'decline' | 'propose' | 'cancel';

export default function BookingDetail() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { bookings, profile, decideBooking, checkIn, demoAnswerProposal } = useBiz();
  const { auth } = useAuth();
  const b = bookings.find((x) => x.id === id);
  const [mode, setMode] = useState<Mode>('none');
  const [reason, setReason] = useState('');
  const [own, setOwn] = useState('');
  const [pDay, setPDay] = useState(b?.date ?? ymd(new Date()));
  const [pTime, setPTime] = useState('');
  const [busy, setBusy] = useState(false);
  if (!b) return <Screen title="예약" onBack={() => router.back()}><Note>찾을 수 없는 예약이에요.</Note></Screen>;

  const l = BOOKING_LABEL[b.status];
  const act = async (fn: () => Promise<unknown>, back = true) => {
    setBusy(true);
    const ok = await run(fn);
    setBusy(false);
    if (ok && back) router.back();
  };
  const why = own.trim() || reason;
  const today = ymd(new Date());
  const days = Array.from({ length: 7 }, (_, i) => addDaysYmd(today, i));
  const slots = slotsFor(profile, pDay, bookings, b.id).filter((x) => x.left > 0);

  let footer: React.ReactNode;
  if (b.status === 'requested' && mode === 'none')
    footer = (
      <>
        <Btn label="수락하고 손님에게 확정 알림" onPress={() => act(() => decideBooking(b.id, { type: 'accept' }))} busy={busy} />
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
          onPress={() => act(() => decideBooking(b.id, { type: mode, reason: why }))}
        />
        <Btn label="돌아가기" kind="ghost" onPress={() => setMode('none')} />
      </>
    );
  else if (mode === 'propose')
    footer = (
      <>
        <Btn
          label={pTime ? `${dateLabel(pDay, true)} ${pTime}로 제안하기` : '시간을 골라 주세요'}
          disabled={!pTime}
          busy={busy}
          onPress={() => act(() => decideBooking(b.id, { type: 'propose', date: pDay, time: pTime }))}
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
  else if (b.status === 'done' && b.jobId) footer = <Btn label="맡은 일 보기" kind="line" onPress={() => router.replace({ pathname: '/job/[id]', params: { id: b.jobId! } })} />;

  return (
    <Screen title={b.item} onBack={() => router.back()} footer={footer}>
      <View style={s.head}>
        <Pill text={l.text} tone={l.tone} />
        <Text style={s.when}>
          {dateLabel(b.date)} {b.time}
        </Text>
      </View>
      <Card>
        <Row k="작업" v={b.service} />
        <Row k="금액" v={priceText(b)} />
        <Row k="걸리는 시간" v={`약 ${b.minutes}분`} tone="mut" />
        <Row k="손님" v={maskKrPhone(b.customerPhone)} />
        <Row k="예약한 때" v={new Date(b.createdAt).toLocaleString('ko-KR', { month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit' })} tone="mut" />
      </Card>
      {b.from ? <Note>“부터” 가격이라 차 상태를 보고 금액을 정해요. 더 드는 부분은 맡은 뒤 추가 작업 동의로 받아요.</Note> : null}
      {b.request ? (
        <Card tone="soft">
          <Text style={s.k}>손님 요청사항</Text>
          <Text style={s.v}>{b.request}</Text>
        </Card>
      ) : null}
      {b.reason ? (
        <Card tone="soft">
          <Text style={s.k}>{b.status === 'declined' ? '거절 이유' : '취소 이유'}{b.cancelledBy === 'customer' ? ' (손님)' : ''}</Text>
          <Text style={s.v}>{b.reason}</Text>
        </Card>
      ) : null}

      {b.status === 'proposed' && b.proposed ? (
        <Card tone="acc">
          <Text style={s.v}>
            {dateLabel(b.proposed.date)} {b.proposed.time}로 바꾸자고 보냈어요. 손님이 수락하면 확정돼요.
          </Text>
          {auth.demo ? (
            <View style={s.row}>
              <Btn label="시연: 손님 수락" kind="line" onPress={() => run(() => demoAnswerProposal(b.id, true))} style={{ flex: 1 }} />
              <Btn label="시연: 손님 거절" kind="line" onPress={() => run(() => demoAnswerProposal(b.id, false))} style={{ flex: 1 }} />
            </View>
          ) : null}
        </Card>
      ) : null}

      {mode === 'decline' || mode === 'cancel' ? (
        <>
          <H sub="손님에게 이 말이 그대로 가요.">{mode === 'decline' ? '거절 이유' : '취소 이유'}</H>
          <View style={s.wrap}>
            {(mode === 'decline' ? DECLINE_REASONS : CANCEL_REASONS).map((r) => (
              <Chip key={r} text={r} on={reason === r && !own.trim()} onPress={() => { setReason(r); setOwn(''); }} />
            ))}
          </View>
          <Field label="직접 쓰기 (선택)" value={own} onChangeText={setOwn} placeholder="예: 그날 기계 점검이 있어요" maxLength={60} />
          {mode === 'decline' ? <Note>거절보다 ‘다른 시간 제안’이 손님을 놓치지 않아요.</Note> : null}
        </>
      ) : null}

      {mode === 'propose' ? (
        <>
          <H sub="빈 시간만 보여요. 손님이 수락하면 바로 확정돼요.">언제로 바꿀까요?</H>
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
        </>
      ) : null}

      {b.status === 'confirmed' && mode === 'none' ? (
        <View style={s.row}>
          <Btn label="노쇼 처리" kind="ghost" onPress={() => act(() => decideBooking(b.id, { type: 'noshow' }))} style={{ flex: 1 }} />
          <Btn label="예약 취소" kind="ghost" onPress={() => setMode('cancel')} style={{ flex: 1 }} />
        </View>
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
  head: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  when: { fontSize: 16, fontWeight: '800', color: C.ink },
  row: { flexDirection: 'row', gap: 8 },
  k: { fontSize: 13, color: C.mut },
  v: { fontSize: 15, color: C.ink, lineHeight: 22 },
  wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  wrapH: { gap: 8, paddingRight: 8 },
  chip: { minHeight: 42, paddingHorizontal: 14, borderRadius: 12, borderWidth: 1.5, borderColor: C.line, justifyContent: 'center' },
  chipS: { width: '22.5%', paddingHorizontal: 0, alignItems: 'center' },
  chipOn: { borderColor: C.accText, backgroundColor: C.accSoft },
  chipT: { fontSize: 14, color: C.ink, fontWeight: '600' },
  chipTOn: { color: C.accText },
});
