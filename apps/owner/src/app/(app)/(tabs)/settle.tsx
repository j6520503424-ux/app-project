import Ionicons from '@expo/vector-icons/Ionicons';
import { Card, colors as C, commas, H, nextPayout, nextTierOf, Note, payoutItems, pct, Row, Screen, TIERS, useAuth, useBiz, won, type Job, type PayoutItem } from '@matgim/core';
import { router } from 'expo-router';
import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

const day = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
const md = (iso: string) => new Date(iso).toLocaleDateString('ko-KR', { month: 'long', day: 'numeric', weekday: 'short' });

export default function Settle() {
  const { shop, jobs, tier, stats, refresh } = useBiz();
  const { auth } = useAuth();
  // 0 = 이번 달, -1 = 지난달 …
  const [off, setOff] = useState(0);
  if (!shop) return null;
  const paid = jobs.filter((j): j is Job & { payment: NonNullable<Job['payment']> } => !!j.payment).sort((a, b) => b.payment.paidAt.localeCompare(a.payment.paidAt));
  const items = payoutItems(jobs).sort((a, b) => b.at.localeCompare(a.at));
  const today = day(new Date());
  const next = nextPayout(jobs);
  const now = new Date();
  const base = new Date(now.getFullYear(), now.getMonth() + off, 1);
  const month = base.getMonth();
  const inMonth = (iso: string) => {
    const d = new Date(iso);
    return d.getFullYear() === base.getFullYear() && d.getMonth() === month;
  };
  // 결제는 결제한 달, 환불은 환불한 달에 넣는다
  const monthItems = items.filter((x) => inMonth(x.at));
  const pays = monthItems.filter((x) => x.kind === 'pay');
  const refunds = monthItems.filter((x) => x.kind === 'refund');
  const oldest = paid.length ? new Date(paid[paid.length - 1].payment.paidAt) : now;
  const canPrev = base > new Date(oldest.getFullYear(), oldest.getMonth(), 1);
  const monthName = `${base.getFullYear() !== now.getFullYear() ? `${base.getFullYear()}년 ` : ''}${month + 1}월`;
  const waitList = monthItems.filter((x) => day(new Date(x.payoutOn)) >= today);
  const doneList = monthItems.filter((x) => day(new Date(x.payoutOn)) < today);
  const total = pays.reduce((a, x) => a + x.job.payment!.total, 0);
  const refundSum = refunds.reduce((a, x) => a + (x.refund?.amount ?? 0), 0);
  const fee = pays.reduce((a, x) => a + x.job.payment!.fee, 0) - refunds.reduce((a, x) => a + (x.refund?.feeBack ?? 0), 0);
  const payout = monthItems.reduce((a, x) => a + x.amount, 0);
  const ptSum = pays.reduce((a, x) => a + (x.job.payment!.usedPoints ?? 0), 0);
  const sumOf = (l: PayoutItem[]) => l.reduce((a, x) => a + x.amount, 0);
  const gold = TIERS[TIERS.length - 1];
  const saved = (total - refundSum) * (tier.rate - gold.rate);
  const up = nextTierOf(stats);
  const acc = shop.bankAccount;

  return (
    <Screen onRefresh={refresh} tabs title="정산">
      <Card tone="dark">
        <Text style={s.k}>{next.date ? `다음 입금 · ${md(next.date)}` : '다음 입금'}</Text>
        <Text style={s.big}>{won(Math.max(0, next.sum))}</Text>
        {next.refunds ? <Text style={s.sub}>환불 {won(next.refunds)}을 뺀 금액이에요</Text> : null}
        {next.sum < 0 ? <Text style={s.sub}>환불이 더 많아 이번엔 입금이 없고, 남은 {won(-next.sum)}은 다음 입금에서 빼요.</Text> : null}
        <Text style={s.sub}>
          {tier.payoutText} · {acc.bank} {acc.account.slice(-4).padStart(8, '*')} ({acc.holder})
          {!auth.demo && acc.account && !acc.verifiedAt ? ' · 맡김이 계좌 확인 중 (확인되면 정산이 나가요)' : ''}
        </Text>
      </Card>

      <View style={s.mNav}>
        <Pressable onPress={() => setOff(off - 1)} disabled={!canPrev} hitSlop={8} style={[s.mBtn, !canPrev && { opacity: 0.3 }]} accessibilityRole="button" accessibilityLabel="지난달">
          <Ionicons name="chevron-back" size={20} color={C.ink} />
        </Pressable>
        <View style={{ alignItems: 'center' }}>
          <Text style={s.mT} accessibilityRole="header">
            {off === 0 ? '이번 달' : monthName}
          </Text>
          <Text style={s.mS}>{off === 0 ? `${month + 1}월 1일부터 오늘까지` : `${month + 1}월 한 달`}</Text>
        </View>
        <Pressable onPress={() => setOff(off + 1)} disabled={off >= 0} hitSlop={8} style={[s.mBtn, off >= 0 && { opacity: 0.3 }]} accessibilityRole="button" accessibilityLabel="다음 달">
          <Ionicons name="chevron-forward" size={20} color={C.ink} />
        </Pressable>
      </View>
      <Card>
        <Row k={`맡김 결제 ${pays.length}건`} v={won(total)} />
        {ptSum ? <Row k="└ 그중 손님 포인트 (맡김 부담)" v={won(ptSum)} tone="mut" /> : null}
        {refunds.length ? <Row k={`환불 ${refunds.length}건`} v={`− ${won(refundSum)}`} tone="mut" /> : null}
        <Row k={off === 0 ? `수수료 (${tier.name} ${pct(tier.rate)}, 카드 포함)` : '수수료 (카드 포함)'} v={`− ${won(fee)}`} tone="mut" />
        <View style={s.hr} />
        <Row k="입금액" v={won(payout)} strong />
        {refunds.length ? <Note>환불한 금액만큼은 수수료도 돌려드려서, 정산에서는 환불 금액에서 그 수수료를 뺀 만큼만 빠져요.</Note> : null}
        <Note>수수료에는 카드 결제 수수료(결제대행사)가 포함돼 있어요. 따로 빠지는 돈은 없어요. 입점비·월 사용료도 없어요.</Note>
      </Card>

      {off === 0 && tier.id !== 'gold' && total > 0 ? (
        <Card tone="acc">
          <Text style={s.tipT}>골드였다면 이번 달 수수료 {won(saved)} 아꼈어요</Text>
          <Text style={s.tipB}>{up ? `${up.tier.name}까지 ${up.needs.join(', ')} 남았어요. 가게 QR로 손님을 연결하고 맡김으로 결제받으면 단골이 늘어요.` : ''}</Text>
        </Card>
      ) : null}

      {monthItems.length ? (
        <>
          {waitList.length ? <H sub={`${waitList.length}건 · ${won(sumOf(waitList))}`}>입금 예정</H> : null}
          {waitList.map((x) => (
            <PayRow key={x.kind + (x.refund?.id ?? x.job.id)} x={x} wait />
          ))}
          {doneList.length ? <H sub={`${doneList.length}건`}>입금 끝</H> : null}
          {doneList.map((x) => (
            <PayRow key={x.kind + (x.refund?.id ?? x.job.id)} x={x} />
          ))}
        </>
      ) : (
        <Card tone="soft">
          <Text style={s.empty}>{paid.length ? `${monthName}에는 맡김 결제가 없어요.` : '아직 맡김으로 받은 결제가 없어요.'}</Text>
        </Card>
      )}
    </Screen>
  );
}

function PayRow({ x, wait }: { x: PayoutItem; wait?: boolean }) {
  const j = x.job;
  const p = j.payment!;
  const r = x.refund;
  const name = j.item || j.service;
  return (
    <Card onPress={() => router.push({ pathname: '/job/[id]', params: { id: j.id } })} label={r ? `${name} 환불 ${won(-x.amount)}` : `${name} 입금 ${won(x.amount)}`}>
      <View style={s.line}>
        <Text style={s.item} numberOfLines={1}>
          {r ? `환불 · ${name}` : name}
        </Text>
        <Text style={[s.amt, wait && { color: C.accText }, r && { color: C.mut }]}>{r ? `− ${won(-x.amount)}` : won(x.amount)}</Text>
      </View>
      {r ? (
        <Text style={s.meta}>
          손님에게 {won(r.amount ?? 0)} 환불 · 수수료 {won(r.feeBack ?? 0)} 돌려드림 · {r.reason}
        </Text>
      ) : (
        <Text style={s.meta}>
          {j.service} · 결제 {won(p.total)}{p.usedPoints ? ` (포인트 ${commas(p.usedPoints)}P 포함)` : ''} · 수수료 {won(p.fee)} ({pct(p.rate)})
        </Text>
      )}
      <Text style={s.meta}>
        {wait ? `${md(x.payoutOn)} 입금${r ? '에서 빼요' : ' 예정'}` : `${md(x.payoutOn)} ${r ? '입금에서 뺐어요' : '입금됨'}`} · {r ? '환불' : '결제'} {md(x.at)}
      </Text>
    </Card>
  );
}

const s = StyleSheet.create({
  mNav: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 8 },
  mBtn: { width: 36, height: 36, borderRadius: 18, backgroundColor: C.soft, alignItems: 'center', justifyContent: 'center' },
  mT: { fontSize: 18, fontWeight: '800', color: C.ink },
  mS: { fontSize: 12, color: C.mut },
  k: { fontSize: 13, color: '#c9cbd1' },
  big: { fontSize: 30, fontWeight: '800', color: '#fff', letterSpacing: -0.5 },
  sub: { fontSize: 13, color: '#c9cbd1', lineHeight: 19 },
  hr: { height: StyleSheet.hairlineWidth, backgroundColor: C.line, marginVertical: 4 },
  tipT: { fontSize: 16, fontWeight: '800', color: C.ink },
  tipB: { fontSize: 14, color: C.ink, lineHeight: 20 },
  line: { flexDirection: 'row', justifyContent: 'space-between', gap: 10 },
  item: { flex: 1, fontSize: 16, fontWeight: '700', color: C.ink },
  amt: { fontSize: 16, fontWeight: '800', color: C.ink },
  meta: { fontSize: 13, color: C.mut, lineHeight: 19 },
  empty: { fontSize: 15, color: C.mut, textAlign: 'center', paddingVertical: 8 },
});
