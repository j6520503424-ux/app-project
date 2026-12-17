import Ionicons from '@expo/vector-icons/Ionicons';
import { Btn, Chips, colors as C, commas, Field, ifNoReply, parseWon, REFUND_REASONS, REFUND_RULES, refundBlock, refundLeft, Screen, splitRefund, useMarket, won } from '@matgim/core';
import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Image, Pressable, StyleSheet, Text, View } from 'react-native';

import { notify, run } from '@/features/notify';
import { Empty } from '@/features/parts';
import { pickPhotos } from '@/features/photos';

type Reason = (typeof REFUND_REASONS)[number];
type Part = 'all' | 'half' | 'part';

/** 환불 요청: 이유 고르기 → (사진·한마디) → 금액 버튼. 10초면 끝나게. */
export default function RefundAsk() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { jobs, shopOf, requestRefund } = useMarket();
  const [reason, setReason] = useState<Reason | undefined>();
  const [detail, setDetail] = useState('');
  const [photo, setPhoto] = useState<string | undefined>();
  const [part, setPart] = useState<Part>('all');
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
  const half = Math.round(left / 2 / 100) * 100;
  const amount = part === 'all' ? left : part === 'half' ? half : parseWon(amountText);
  const split = amount > 0 && amount <= left ? splitRefund(j.payment, amount) : null;
  const needText = reason === '기타' && detail.trim().length < 2;
  const ok = !!reason && !needText && !!split;
  const addPhoto = async () => {
    const got = await pickPhotos('library', false);
    if (got[0]) setPhoto(got[0]);
  };
  const send = () =>
    run(async () => {
      if (!reason) return;
      setBusy(true);
      try {
        await requestRefund(j.id, { reason, detail, amount, photoUri: photo });
        notify('환불 요청을 보냈어요', `${m.shop.name}에서 ${REFUND_RULES.replyDays}일 안에 답해요. 답이 없으면 ${ifNoReply(amount)}.`);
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
          label={ok ? `${won(amount)} 환불 요청하기` : !reason ? '어떤 문제인지 골라 주세요' : needText ? '어떤 문제인지 짧게 적어 주세요' : '금액을 확인해 주세요'}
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

      <Chips label="어떤 문제인가요?" options={REFUND_REASONS.map((r) => ({ value: r, label: r }))} value={reason} onChange={setReason} />

      <View style={{ gap: 8 }}>
        <Text style={s.sec}>사진 한 장 (있으면 빨리 끝나요)</Text>
        {photo ? (
          <View style={s.phRow}>
            <Image source={{ uri: photo }} style={s.ph} accessibilityLabel="환불 요청 사진" />
            <Pressable onPress={() => setPhoto(undefined)} hitSlop={8} accessibilityRole="button" accessibilityLabel="사진 빼기">
              <Text style={s.link}>빼기</Text>
            </Pressable>
          </View>
        ) : (
          <Pressable onPress={addPhoto} style={[s.ph, s.addPh]} accessibilityRole="button" accessibilityLabel="사진 넣기">
            <Ionicons name="camera-outline" size={24} color={C.mut} />
            <Text style={s.addT}>사진 넣기</Text>
          </Pressable>
        )}
      </View>

      <Field
        label={reason === '기타' ? '어떤 문제인지 적어 주세요' : '한마디 (선택)'}
        value={detail}
        onChangeText={setDetail}
        placeholder="예: 소매 얼룩이 그대로예요"
        maxLength={500}
      />

      <Chips
        label="얼마를 돌려받을까요?"
        options={[
          { value: 'all', label: `전부 ${won(left)}` },
          ...(half > 0 && half < left ? [{ value: 'half' as const, label: `절반 ${won(half)}` }] : []),
          { value: 'part', label: '직접 입력' },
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
        가게가 {REFUND_RULES.replyDays}일 안에 답해요. 답이 없으면 {commas(REFUND_RULES.autoMax)}원까지는 요청대로 환불되고, 그보다 크면 맡김이 사진과 기록을 보고 정해요. 이미 끝난 작업은 단순히 마음이 바뀌었다는 이유로는 환불이 어려워요. 해결되지 않으면 한국소비자원(1372)에 조정을 신청할 수 있어요.
      </Text>
    </Screen>
  );
}

const s = StyleSheet.create({
  shop: { fontSize: 14, color: C.mut },
  h: { fontSize: 20, fontWeight: '800', color: C.ink, letterSpacing: -0.4 },
  sec: { fontSize: 14, fontWeight: '700', color: C.ink },
  phRow: { flexDirection: 'row', alignItems: 'flex-end', gap: 12 },
  ph: { width: 88, height: 88, borderRadius: 12, backgroundColor: C.soft },
  addPh: { alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: C.line, borderStyle: 'dashed', gap: 2 },
  addT: { fontSize: 12, color: C.mut },
  link: { fontSize: 14, color: C.mut, textDecorationLine: 'underline' },
  split: { borderWidth: 1, borderColor: C.line, borderRadius: 14, padding: 14, gap: 4 },
  splitT: { fontSize: 14, fontWeight: '800', color: C.ink },
  splitB: { fontSize: 14, color: C.ink, lineHeight: 20 },
  small: { fontSize: 12, color: C.mut, lineHeight: 18 },
});
