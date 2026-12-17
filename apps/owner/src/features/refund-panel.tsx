import Ionicons from '@expo/vector-icons/Ionicons';
import {
  Btn, Chips, colors as C, commas, Field, openRefund, OWNER_REFUND_REASONS, parseWon, REFUND_ANSWERS, REFUND_RULES, refundLabel, refundLeft, replyDue, splitRefund, useBiz, won,
  type Job, type Refund,
} from '@matgim/core';
import { useState } from 'react';
import { Image, Pressable, StyleSheet, Text, View } from 'react-native';

import { confirmAsk, notify, run } from '@/features/notify';

const md = (iso: string) => new Date(iso).toLocaleDateString('ko-KR', { month: 'long', day: 'numeric', weekday: 'short' });
const ICON: Record<string, keyof typeof Ionicons.glyphMap> = { acc: 'time-outline', warn: 'alert-circle-outline', ok: 'checkmark-circle', mut: 'remove-circle-outline' };
const TONE: Record<string, { bg: string; bd: string; fg: string }> = {
  acc: { bg: '#f0fbfb', bd: '#bfe9e8', fg: C.accText },
  warn: { bg: '#fff8e6', bd: '#ffe08a', fg: '#b35c00' },
  ok: { bg: '#ebfbee', bd: '#b2f2bb', fg: '#2b8a3e' },
  mut: { bg: C.soft, bd: C.line, fg: C.mut },
};

type Mode = 'refund' | 'redo' | 'decline';
type OwnerReason = (typeof OWNER_REFUND_REASONS)[number];

/** 작업 상세의 환불 영역: 손님 요청에 답하기, 끝난 환불 보기, 사장님이 먼저 환불하기 */
export function RefundPanel({ job, demo }: { job: Job; demo: boolean }) {
  const { demoRefundRequest } = useBiz();
  const open = openRefund(job);
  const shown = (job.refunds ?? []).filter((r) => r.status !== 'closed' || r.openedBy !== 'owner');
  const p = job.payment;
  if (!p) return null;
  const left = refundLeft(p);
  return (
    <View style={{ gap: 10 }}>
      {shown.map((r) => (r === open && r.status === 'requested' ? <AnswerCard key={r.id} job={job} r={r} /> : <StatusCard key={r.id} r={r} />))}
      {!open && left > 0 ? <OwnerRefund job={job} /> : null}
      {!open && left > 0 && demo ? <Btn label="시연: 손님이 환불 요청" kind="line" onPress={() => run(() => demoRefundRequest(job.id))} /> : null}
    </View>
  );
}

function Head({ r }: { r: Refund }) {
  const l = refundLabel(r, 'owner');
  const t = TONE[l.tone];
  return (
    <>
      <View style={s.top}>
        <Ionicons name={ICON[l.tone]} size={20} color={t.fg} />
        <Text style={[s.title, { color: t.fg }]}>{l.title}</Text>
      </View>
      {l.body ? <Text style={s.body}>{l.body}</Text> : null}
      <View style={s.facts}>
        <Text style={s.fact}>
          {r.openedBy === 'owner' ? `사장님이 먼저 환불 · ${r.reason}` : `손님 요청 ${md(r.requestedAt)} · ${r.reason} · ${won(r.asked)}`}
        </Text>
        {r.status === 'requested' ? <Text style={[s.fact, s.due]}>답할 기한 {md(replyDue(r))}</Text> : null}
        {r.detail ? <Text style={s.quote}>“{r.detail}”</Text> : null}
        {r.photoUri ? <Image source={{ uri: r.photoUri }} style={s.photo} accessibilityLabel="손님이 넣은 사진" /> : null}
        {r.answer ? <Text style={s.fact}>보낸 답: {r.answer}</Text> : null}
        {r.status === 'refunded' && r.payoutOn ? <Text style={s.fact}>{md(r.payoutOn)} 입금에서 빼요</Text> : null}
      </View>
    </>
  );
}

function StatusCard({ r }: { r: Refund }) {
  const t = TONE[refundLabel(r, 'owner').tone];
  return (
    <View style={[s.card, { backgroundColor: t.bg, borderColor: t.bd }]}>
      <Head r={r} />
    </View>
  );
}

/** 손님 환불 요청에 답하기: 버튼 하나로 (요청대로 환불 · 다시 해 드림 · 원래 있던 상태). 금액·문구를 바꾸고 싶을 때만 펼친다. */
function AnswerCard({ job, r }: { job: Job; r: Refund }) {
  const { answerRefund } = useBiz();
  const p = job.payment!;
  const left = refundLeft(p);
  const asked = Math.min(r.asked, left);
  const [custom, setCustom] = useState(false);
  const [mode, setMode] = useState<Mode>('refund');
  const [amountText, setAmountText] = useState(String(asked));
  const [note, setNote] = useState<string>(REFUND_ANSWERS.refund);
  const [busy, setBusy] = useState<Mode | null>(null);
  const amount = parseWon(amountText);
  const amountOk = amount > 0 && amount <= left;
  const noteOk = mode === 'refund' || note.trim().length >= REFUND_RULES.answerMin;
  const split = amountOk ? splitRefund(p, amount) : null;
  const t = TONE.warn;

  const answer = (m: Mode, amt: number, text: string) =>
    run(async () => {
      if (m === 'refund' && !(await confirmAsk(`${won(amt)} 환불할까요?`, '손님 결제가 바로 취소되고, 되돌릴 수 없어요.', '환불하기'))) return;
      if (
        m === 'decline' &&
        !(await confirmAsk('환불을 거절할까요?', `손님에게 이 말이 그대로 가요:\n“${text.trim()}”\n\n손님이 동의하지 않으면 맡김이 맡을 때·끝날 때 사진과 기록을 보고 정해요.`, '거절 보내기'))
      )
        return;
      setBusy(m);
      try {
        await answerRefund(job.id, m === 'refund' ? { type: 'refund', amount: amt, note: text } : { type: m, note: text });
        notify(
          m === 'refund' ? '환불했어요' : '손님에게 답을 보냈어요',
          m === 'refund' ? '결제 취소가 끝나면 정산에 반영돼요.' : `손님이 ${REFUND_RULES.closeDays}일 안에 조정을 요청하지 않으면 이대로 끝나요.`,
        );
      } finally {
        setBusy(null);
      }
    });
  const pickMode = (m: Mode) => {
    setMode(m);
    setNote(REFUND_ANSWERS[m]);
  };

  return (
    <View style={[s.card, { backgroundColor: t.bg, borderColor: t.bd }]}>
      <Head r={r} />
      {!custom ? (
        <View style={s.quick}>
          <Btn label={`요청대로 ${won(asked)} 환불`} onPress={() => answer('refund', asked, REFUND_ANSWERS.refund)} busy={busy === 'refund'} disabled={!!busy} />
          <Btn label="무료로 다시 해 드릴게요" kind="line" onPress={() => answer('redo', 0, REFUND_ANSWERS.redo)} busy={busy === 'redo'} disabled={!!busy} />
          {r.reason === '맡긴 것이 상했어요' ? (
            <Btn label="원래 있던 상태예요 (맡을 때 사진)" kind="line" onPress={() => answer('decline', 0, REFUND_ANSWERS.decline)} busy={busy === 'decline'} disabled={!!busy} />
          ) : null}
          <Pressable onPress={() => setCustom(true)} hitSlop={8} accessibilityRole="button" style={{ alignSelf: 'center' }}>
            <Text style={s.link}>금액이나 문구를 바꿔서 답하기</Text>
          </Pressable>
        </View>
      ) : (
        <>
          <Chips
            label="어떻게 할까요?"
            options={[
              { value: 'refund', label: '환불' },
              { value: 'redo', label: '다시 작업' },
              { value: 'decline', label: '거절' },
            ]}
            value={mode}
            onChange={pickMode}
          />
          {mode === 'refund' ? (
            <>
              <Field
                label="환불 금액"
                value={amountText}
                onChangeText={(v) => setAmountText(v.replace(/[^0-9]/g, ''))}
                keyboardType="number-pad"
                suffix="원"
                error={amountText && !amountOk ? `1원부터 ${won(left)}까지 돌려줄 수 있어요.` : undefined}
                hint={`손님 요청 ${won(r.asked)} · 최대 ${won(left)}`}
              />
              {split ? (
                <Text style={s.fact}>
                  손님에게: 결제 취소 {won(split.cash)}{split.points ? ` + 포인트 ${commas(split.points)}P` : ''} · 수수료는 남은 금액으로 다시 계산해요
                </Text>
              ) : null}
            </>
          ) : null}
          <Field label="손님에게 보낼 말" value={note} onChangeText={setNote} multiline maxLength={300} />
          <View style={s.btns}>
            <Btn label="닫기" kind="line" onPress={() => setCustom(false)} style={{ flex: 0.6 }} />
            <Btn
              label={mode === 'refund' ? (amountOk ? `${won(amount)} 환불하기` : '금액을 확인해 주세요') : noteOk ? '손님에게 보내기' : `${REFUND_RULES.answerMin}자 이상 적어 주세요`}
              onPress={() => answer(mode, amount, note)}
              disabled={(mode === 'refund' ? !amountOk : !noteOk) || !!busy}
              busy={!!busy}
              style={{ flex: 1 }}
            />
          </View>
        </>
      )}
    </View>
  );
}

/** 손님 요청 없이 사장님이 먼저 돌려줄 때 (금액 잘못 받음 등) */
function OwnerRefund({ job }: { job: Job }) {
  const { refundJob } = useBiz();
  const p = job.payment!;
  const left = refundLeft(p);
  const [on, setOn] = useState(false);
  const [reason, setReason] = useState<OwnerReason | undefined>();
  const [amountText, setAmountText] = useState('');
  const [busy, setBusy] = useState(false);
  const amount = parseWon(amountText);
  const amountOk = amount > 0 && amount <= left;
  const split = amountOk ? splitRefund(p, amount) : null;
  if (!on) return <Btn label="직접 환불하기" kind="ghost" onPress={() => setOn(true)} />;

  const send = () =>
    run(async () => {
      if (!reason || !(await confirmAsk(`${won(amount)} 환불할까요?`, '손님 결제가 바로 취소되고, 되돌릴 수 없어요.', '환불하기'))) return;
      setBusy(true);
      try {
        await refundJob(job.id, amount, reason);
        setOn(false);
        notify('환불했어요', '손님에게 알림이 가고, 정산에 반영돼요.');
      } finally {
        setBusy(false);
      }
    });

  return (
    <View style={[s.card, { backgroundColor: '#fff', borderColor: C.line }]}>
      <Text style={s.title}>직접 환불하기</Text>
      <Chips label="이유" options={OWNER_REFUND_REASONS.map((r) => ({ value: r, label: r }))} value={reason} onChange={setReason} />
      <Field
        label="환불 금액"
        value={amountText}
        onChangeText={(v) => setAmountText(v.replace(/[^0-9]/g, ''))}
        keyboardType="number-pad"
        suffix="원"
        placeholder={commas(left)}
        error={amountText && !amountOk ? `1원부터 ${won(left)}까지 돌려줄 수 있어요.` : undefined}
        hint={`최대 ${won(left)}`}
      />
      {split ? <Text style={s.fact}>손님에게: 결제 취소 {won(split.cash)}{split.points ? ` + 포인트 ${commas(split.points)}P` : ''}</Text> : null}
      <View style={s.btns}>
        <Btn label="닫기" kind="line" onPress={() => setOn(false)} style={{ flex: 0.6 }} />
        <Btn label={amountOk && reason ? `${won(amount)} 환불하기` : !reason ? '이유를 골라 주세요' : '금액을 적어 주세요'} onPress={send} disabled={!amountOk || !reason} busy={busy} style={{ flex: 1 }} />
      </View>
    </View>
  );
}

const s = StyleSheet.create({
  card: { borderWidth: 1, borderRadius: 14, padding: 14, gap: 10 },
  top: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  title: { flex: 1, fontSize: 16, fontWeight: '800', color: C.ink },
  body: { fontSize: 14, color: C.ink, lineHeight: 20 },
  facts: { gap: 4 },
  fact: { fontSize: 13, color: C.mut, lineHeight: 19 },
  due: { color: '#b35c00', fontWeight: '700' },
  quote: { fontSize: 14, color: C.ink, lineHeight: 20, fontStyle: 'italic' },
  btns: { flexDirection: 'row', gap: 8 },
  quick: { gap: 8 },
  link: { fontSize: 13, color: C.mut, textDecorationLine: 'underline', paddingVertical: 4 },
  photo: { width: 96, height: 96, borderRadius: 10, marginTop: 4, backgroundColor: C.soft },
});
