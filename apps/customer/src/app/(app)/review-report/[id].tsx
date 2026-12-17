import { authorLabel, Btn, Chips, colors as C, CUSTOMER_REPORT_REASONS, Note, Screen, SUPPORT, useMarket, type Review } from '@matgim/core';
import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { notify, run } from '@/features/notify';
import { Empty, Stars } from '@/features/parts';

type Reason = (typeof CUSTOMER_REPORT_REASONS)[number];

/**
 * 남의 후기 신고·차단.
 * 신고: 나에게는 바로 안 보이고, 맡김이 보고 규칙에 어긋나면 모두에게 가린다.
 * 차단: 이 후기를 쓴 사람의 후기가 나에게 모두 안 보인다. 내 정보 › 차단한 사용자에서 푼다.
 */
export default function ReviewReport() {
  const { id, shop } = useLocalSearchParams<{ id: string; shop: string }>();
  const { me, shopOf, reportReview, blockAuthor } = useMarket();
  // 신고·차단하면 목록에서 빠지므로 처음 본 후기를 붙잡아 둔다
  const [r] = useState<Review | undefined>(() => shopOf(shop)?.reviews.find((x) => x.id === id));
  const [reason, setReason] = useState<Reason | undefined>();
  const [busy, setBusy] = useState(false);
  if (!r || r.customerPhone === me)
    return (
      <Screen onBack={() => router.back()} title="후기 신고·차단">
        <Empty icon="chatbubble-ellipses-outline" title="후기를 찾지 못했어요" />
      </Screen>
    );
  const who = authorLabel(r);

  const report = async () => {
    if (!reason) return;
    setBusy(true);
    const ok = await run(() => reportReview(r, reason));
    setBusy(false);
    if (ok) {
      notify('신고했어요', '이 후기는 이제 보이지 않아요. 맡김이 확인하고 규칙에 어긋나면 모두에게 가려요.');
      router.back();
    }
  };
  const block = async () => {
    setBusy(true);
    const ok = await run(() => blockAuthor(r));
    setBusy(false);
    if (ok) {
      notify(`${who}을 차단했어요`, '이 사람의 후기가 이제 보이지 않아요. 내 정보 › 차단한 사용자에서 풀 수 있어요.');
      router.back();
    }
  };

  return (
    <Screen onBack={() => router.back()} title="후기 신고·차단">
      <View style={s.card}>
        <View style={s.top}>
          <Stars n={r.rating} />
          <Text style={s.meta}>
            {r.service} · {who}
          </Text>
        </View>
        <Text style={s.t} numberOfLines={4}>
          {r.text}
        </Text>
        {r.reply ? (
          <Text style={s.reply} numberOfLines={2}>
            사장님 답글: {r.reply.text}
          </Text>
        ) : null}
      </View>

      <View style={s.sec}>
        <Text style={s.h}>신고하기</Text>
        <Text style={s.sub}>후기나 사장님 답글에 문제가 있으면 이유를 골라 주세요. 신고한 후기는 지금부터 나에게 보이지 않아요.</Text>
        <Chips options={CUSTOMER_REPORT_REASONS.map((x) => ({ value: x, label: x }))} value={reason} onChange={setReason} />
        <Btn label="신고하기" onPress={report} disabled={!reason || busy} />
      </View>

      <View style={s.sec}>
        <Text style={s.h}>{who} 차단하기</Text>
        <Text style={s.sub}>이 사람이 쓴 후기가 나에게 모두 보이지 않아요. 상대에게는 알리지 않아요.</Text>
        <Btn label="차단하기" kind="line" onPress={block} disabled={busy} />
      </View>

      <Note>맡김은 신고를 받으면 1일 안에 확인해요. 욕설·음란·혐오 표현은 허용하지 않아요. 급한 일은 고객센터({SUPPORT.phone})로 알려 주세요.</Note>
    </Screen>
  );
}

const s = StyleSheet.create({
  card: { borderWidth: 1, borderColor: C.line, borderRadius: 16, padding: 14, gap: 8 },
  top: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  meta: { fontSize: 12, color: C.mut },
  t: { fontSize: 14, color: C.ink, lineHeight: 20 },
  reply: { fontSize: 13, color: C.mut, backgroundColor: C.soft, borderRadius: 10, padding: 10 },
  sec: { gap: 10, marginTop: 6 },
  h: { fontSize: 17, fontWeight: '800', color: C.ink },
  sub: { fontSize: 13, color: C.mut, lineHeight: 19 },
});
