import { Btn, Chips, colors as C, commas, Field, parseWon, REFUND_REASONS, REFUND_RULES, refundBlock, refundLeft, Screen, splitRefund, useMarket, won } from '@matgim/core';
import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { notify, run } from '@/features/notify';
import { Empty } from '@/features/parts';

type Reason = (typeof REFUND_REASONS)[number];

/** 환불 요청: 이유 · 무엇이 달랐는지 · 전부/일부. 가게가 3일 안에 답하고, 아니면 맡김이 살펴본다. */
export default function RefundAsk() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { jobs, shopOf, requestRefund } = useMarket();
  const [reason, setReason] = useState<Reason | undefined>();
  const [detail, setDetail] = useState('');
  const [part, setPart] = useState<'all' | 'part'>('all');
  const [amountText, setAmountText] = useState('');
  const [busy, setBusy] = useState(false);
  const j = jobs.find((x) => x.id === id);
  const m = shopOf(j?.shopId);
  const block = j ? refundBlock(j) : '';
  if (!j || !m || !j.payment || block)
    return (
      <Screen onBack={() => router.back()} title="환불 요청">
        <Empty icon="return-down-back-outline" title={block || '맡긴 일을 찾지 못했어요'} />
      </Screen>
    );
  const left = refundLeft(j.payment);
  const amount = part === 'all' ? left : parseWon(amountText);
  const split = amount > 0 && amount <= left ? splitRefund(j.payment, amount) : null;
  const len = detail.trim().length;
  const ok = !!reason && len >= REFUND_RULES.detailMin && !!split;
  const send = () =>
    run(async () => {
      if (!reason) return;
      setBusy(true);
      try {
        await requestRefund(j.id, { reason, detail, amount });
        notify('환불 요청을 보냈어요', `${m.shop.name}에서 ${REFUND_RULES.replyDays}일 안에 답해요. 답이 없으면 맡김이 직접 살펴봐요.`);
        router.back();
      } finally {
        setBusy(false);
      }
    });

  return (
    <Screen
      onBack={() => router.back()}
      title="환불 요청"
      footer={
        <Btn
          label={ok ? `${won(amount)} 환불 요청하기` : !reason ? '이유를 골라 주세요' : len < REFUND_RULES.detailMin ? `${REFUND_RULES.detailMin}자 이상 적어 주세요` : '금액을 확인해 주세요'}
          onPress={send}
          disabled={!ok}
          busy={busy}
        />
      }>
      <View>
        <Text style={s.shop}>{m.shop.name}</Text>
        <Text style={s.h} accessibilityRole="header">
          {j.item || j.service} · {j.service}
        </Text>
      </View>

      <View style={s.box}>
        <Text style={s.boxT}>이럴 때 환불받을 수 있어요</Text>
        <Text style={s.boxB}>· 작업이 가게 안내나 예약 때 정한 내용과 다르게 됐을 때</Text>
        <Text style={s.boxB}>· 결제가 잘못됐을 때 (두 번 결제, 동의하지 않은 금액)</Text>
        <Text style={s.boxB}>이미 끝난 작업은 단순히 마음이 바뀌었다는 이유로는 환불이 어려워요.</Text>
      </View>

      <Chips label="어떤 문제인가요?" options={REFUND_REASONS.map((r) => ({ value: r, label: r }))} value={reason} onChange={setReason} />

      <Field
        label="무엇이 달랐는지 알려 주세요"
        value={detail}
        onChangeText={setDetail}
        placeholder="예: 소매 얼룩을 빼 주기로 했는데 그대로 남아 있어요"
        multiline
        maxLength={500}
        hint={`${len}/500 · 가게와 맡김이 맡기 전·후 사진과 함께 봐요`}
        style={{ minHeight: 96, textAlignVertical: 'top' }}
      />

      <Chips
        label="얼마를 돌려받을까요?"
        options={[
          { value: 'all', label: `전부 ${won(left)}` },
          { value: 'part', label: '일부만' },
        ]}
        value={part}
        onChange={setPart}
      />
      {part === 'part' ? (
        <Field
          label="돌려받을 금액"
          value={amountText}
          onChangeText={(v) => setAmountText(v ? commas(parseWon(v)) : '')}
          keyboardType="number-pad"
          suffix="원"
          placeholder="0"
          error={amount > left ? `${won(left)}까지 요청할 수 있어요` : undefined}
        />
      ) : null}

      {split ? (
        <View style={s.split}>
          <Text style={s.splitT}>정해지면 이렇게 돌려받아요</Text>
          {split.cash ? <Text style={s.splitB}>· 결제 취소 {won(split.cash)} ({j.payment.method ?? '결제 수단'}, 3~7영업일)</Text> : null}
          {split.points ? <Text style={s.splitB}>· 포인트 {commas(split.points)}P (결제에 쓴 포인트, 바로 쓸 수 있음)</Text> : null}
        </View>
      ) : null}

      <Text style={s.small}>
        가게가 {REFUND_RULES.replyDays}일 안에 환불·다시 작업·거절 중에서 답해요. 가게 답에 동의하지 않거나 답이 없으면 맡김이 사진과 기록을 보고 조정을 도와요. 해결되지 않으면 한국소비자원(1372)에 조정을 신청할 수 있어요.
      </Text>
    </Screen>
  );
}

const s = StyleSheet.create({
  shop: { fontSize: 14, color: C.mut },
  h: { fontSize: 20, fontWeight: '800', color: C.ink, letterSpacing: -0.4 },
  box: { backgroundColor: C.soft, borderRadius: 14, padding: 14, gap: 4 },
  boxT: { fontSize: 15, fontWeight: '800', color: C.ink, marginBottom: 2 },
  boxB: { fontSize: 14, color: C.ink, lineHeight: 20 },
  split: { borderWidth: 1, borderColor: C.line, borderRadius: 14, padding: 14, gap: 4 },
  splitT: { fontSize: 14, fontWeight: '800', color: C.ink },
  splitB: { fontSize: 14, color: C.ink, lineHeight: 20 },
  small: { fontSize: 12, color: C.mut, lineHeight: 18 },
});
