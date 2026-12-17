import { colors as C, commas, formatBizNo, formatTel, industryOf, Screen, useMarket, won } from '@matgim/core';
import { router, useLocalSearchParams } from 'expo-router';
import { StyleSheet, Text, View } from 'react-native';

import { notify } from '@/features/notify';
import { Empty } from '@/features/parts';

const at = (iso: string) => {
  const d = new Date(iso);
  const p = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}.${p(d.getMonth() + 1)}.${p(d.getDate())} ${p(d.getHours())}:${p(d.getMinutes())}`;
};

/** 영수증: 결제가 끝난 일의 금액 내역과 가게(판매자) 정보. 맡김은 결제를 대신 받아 주는 곳이라 판매자는 가게다. */
export default function Receipt() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { jobs, shopOf } = useMarket();
  const j = jobs.find((x) => x.id === id);
  const m = shopOf(j?.shopId);
  const pay = j?.payment;
  if (!j || !m || !pay)
    return (
      <Screen onBack={() => router.back()} title="영수증">
        <Empty icon="receipt-outline" title="결제가 끝난 일만 영수증이 있어요" />
      </Screen>
    );
  const extras = j.extras.filter((e) => e.status === 'approved');
  const used = pay.usedPoints ?? 0;

  return (
    <Screen onBack={() => router.back()} title="영수증">
      <View style={s.paper}>
        <Text style={s.shop}>{m.shop.name}</Text>
        <Text style={s.meta}>{industryOf(m.shop.industry).name}</Text>
        <Text style={s.total}>{won(pay.total - used)}</Text>
        <Text style={s.meta}>{at(pay.paidAt)} 결제 · {pay.method ?? '카드'}</Text>

        <View style={s.cut} />
        <Row k={j.service} v={won(j.basePrice)} />
        {extras.map((e) => (
          <Row key={e.id} k={`${e.title} (추가 · 동의함)`} v={`+${won(e.amount)}`} />
        ))}
        <Row k="합계" v={won(pay.total)} bold />
        {used ? <Row k="포인트 사용" v={`-${won(used)}`} tone /> : null}
        <Row k="결제한 금액" v={won(pay.total - used)} bold big />
        {pay.refunded ? <Row k="환불" v={`-${won(pay.refunded)}`} tone /> : null}
        {pay.refunded ? <Row k="└ 결제 취소" v={won(pay.cashRefunded ?? 0)} /> : null}
        {pay.refunded && pay.refunded > (pay.cashRefunded ?? 0) ? <Row k="└ 포인트로 돌려받음" v={`${commas(pay.refunded - (pay.cashRefunded ?? 0))}P`} /> : null}
        {pay.refunded ? <Row k="환불 뒤 금액" v={won(pay.total - pay.refunded)} bold /> : null}

        <View style={s.cut} />
        <Row k="맡긴 것" v={j.item} />
        <Row k="맡긴 날" v={at(j.createdAt)} />
        <View style={s.cut} />
        <Text style={s.secK}>판매자</Text>
        <Row k="상호" v={m.shop.name} />
        <Row k="대표자" v={m.shop.ownerName || '-'} />
        <Row k="사업자등록번호" v={m.shop.bizNo ? formatBizNo(m.shop.bizNo) : '-'} />
        <Row k="주소" v={`${m.shop.address} ${m.shop.addressDetail}`.trim()} />
        <Row k="전화" v={formatTel(m.shop.phone)} />
        <Text style={s.note}>맡김은 결제를 대신 받아 가게에 전해 주는 곳이에요. 작업에 대한 책임과 현금영수증·세금계산서 발행은 가게에 있어요.</Text>
      </View>
      <Text onPress={() => notify('영수증 저장', '화면을 캡처해 두시면 돼요. (정식판에서는 이메일로도 보내 드려요)')} style={s.save} accessibilityRole="button">
        영수증 저장하기
      </Text>
    </Screen>
  );
}

function Row({ k, v, bold, big, tone }: { k: string; v: string; bold?: boolean; big?: boolean; tone?: boolean }) {
  return (
    <View style={s.row}>
      <Text style={[s.k, bold && s.b]}>{k}</Text>
      <Text style={[s.v, bold && s.b, big && { fontSize: 18, color: C.accText }, tone && { color: C.accText }]}>{v}</Text>
    </View>
  );
}

const s = StyleSheet.create({
  paper: { backgroundColor: '#fff', borderWidth: 1, borderColor: C.line, borderRadius: 18, padding: 18, gap: 8 },
  shop: { fontSize: 18, fontWeight: '800', color: C.ink, textAlign: 'center' },
  meta: { fontSize: 13, color: C.mut, textAlign: 'center' },
  total: { fontSize: 32, fontWeight: '800', color: C.ink, textAlign: 'center', marginTop: 6 },
  cut: { borderTopWidth: 1, borderTopColor: C.line, borderStyle: 'dashed', marginVertical: 6 },
  row: { flexDirection: 'row', justifyContent: 'space-between', gap: 12 },
  k: { flexShrink: 1, fontSize: 14, color: C.mut },
  v: { flexShrink: 1, fontSize: 14, color: C.ink, fontWeight: '600', textAlign: 'right' },
  b: { color: C.ink, fontWeight: '800' },
  secK: { fontSize: 13, fontWeight: '800', color: C.ink },
  note: { fontSize: 12, color: C.mut, lineHeight: 18, marginTop: 4 },
  save: { textAlign: 'center', fontSize: 14, fontWeight: '700', color: C.accText, paddingVertical: 10 },
});
