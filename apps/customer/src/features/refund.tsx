import Ionicons from '@expo/vector-icons/Ionicons';
import { Btn, colors as C, commas, isOpenRefund, refundLabel, replyDue, useMarket, won, type Job, type Refund } from '@matgim/core';
import { Image, StyleSheet, Text, View } from 'react-native';

import { run } from '@/features/notify';

const md = (iso: string) => new Date(iso).toLocaleDateString('ko-KR', { month: 'long', day: 'numeric' });

const ICON: Record<string, keyof typeof Ionicons.glyphMap> = { acc: 'time-outline', warn: 'alert-circle-outline', ok: 'checkmark-circle', mut: 'remove-circle-outline' };
const TONE: Record<string, { bg: string; bd: string; fg: string }> = {
  acc: { bg: '#fff6f1', bd: '#ffd9c7', fg: C.accText },
  warn: { bg: '#fff8e6', bd: '#ffe08a', fg: '#b35c00' },
  ok: { bg: '#ebfbee', bd: '#b2f2bb', fg: '#2b8a3e' },
  mut: { bg: C.soft, bd: C.line, fg: C.mut },
};

/** 맡긴 일 화면의 환불 카드: 진행 중인 것 하나 + 끝난 환불 */
export function RefundCards({ j }: { j: Job }) {
  const list = (j.refunds ?? []).filter((r) => isOpenRefund(r) || r.status === 'refunded' || (r.status === 'closed' && r.openedBy === 'customer'));
  if (!list.length) return null;
  return (
    <View style={{ gap: 10 }}>
      {list.map((r) => (
        <RefundCard key={r.id} j={j} r={r} />
      ))}
    </View>
  );
}

function RefundCard({ j, r }: { j: Job; r: Refund }) {
  const { replyRefund } = useMarket();
  const l = refundLabel(r, 'customer');
  const t = TONE[l.tone];
  return (
    <View style={[s.card, { backgroundColor: t.bg, borderColor: t.bd }]} accessibilityRole="summary">
      <View style={s.top}>
        <Ionicons name={ICON[l.tone]} size={20} color={t.fg} />
        <Text style={[s.title, { color: t.fg }]}>{l.title}</Text>
      </View>
      {l.body ? <Text style={s.body}>{l.body}</Text> : null}
      <View style={s.facts}>
        <Text style={s.fact}>
          {r.openedBy === 'owner' ? '가게가 먼저 환불' : `요청 ${md(r.requestedAt)} · ${r.reason} · ${won(r.asked)}`}
        </Text>
        {r.status === 'requested' ? <Text style={s.fact}>가게 답 기한 {md(replyDue(r))}</Text> : null}
        {r.detail ? <Text style={s.quote}>“{r.detail}”</Text> : null}
        {r.photoUri ? <Image source={{ uri: r.photoUri }} style={s.photo} accessibilityLabel="환불 요청에 넣은 사진" /> : null}
      </View>
      {r.answer && r.status !== 'closed' ? (
        <View style={s.answer}>
          <Text style={s.ansH}>{/^(맡김|가게가 \d일 안에 답하지)/.test(r.answer) ? '맡김' : '가게 답'}</Text>
          <Text style={s.ansT}>{r.answer}</Text>
        </View>
      ) : null}
      {r.status === 'refunded' && r.points ? <Text style={s.fact}>포인트 {commas(r.points)}P를 돌려받았어요.</Text> : null}
      {r.status === 'redo' || r.status === 'declined' ? (
        <View style={s.btns}>
          <Btn label={r.status === 'redo' ? '다시 작업 받을게요' : '받아들일게요'} kind="line" onPress={() => run(() => replyRefund(j.id, 'accept'))} />
          <Btn label="동의하지 않아요 · 맡김에 조정 요청" onPress={() => run(() => replyRefund(j.id, 'escalate'))} />
        </View>
      ) : null}
      {r.status === 'requested' ? <Btn label="환불 요청 거두기" kind="ghost" onPress={() => run(() => replyRefund(j.id, 'withdraw'))} /> : null}
    </View>
  );
}

const s = StyleSheet.create({
  card: { borderWidth: 1.5, borderRadius: 16, padding: 14, gap: 8 },
  top: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  title: { flex: 1, fontSize: 16, fontWeight: '800' },
  body: { fontSize: 14, color: C.ink, lineHeight: 20 },
  facts: { gap: 2 },
  fact: { fontSize: 13, color: C.mut, lineHeight: 19 },
  quote: { fontSize: 14, color: C.ink, lineHeight: 20, marginTop: 2 },
  answer: { backgroundColor: '#fff', borderRadius: 10, padding: 10, gap: 2 },
  ansH: { fontSize: 12, fontWeight: '700', color: C.mut },
  ansT: { fontSize: 14, color: C.ink, lineHeight: 20 },
  btns: { gap: 8 },
  photo: { width: 88, height: 88, borderRadius: 10, marginTop: 4, backgroundColor: C.soft },
});
