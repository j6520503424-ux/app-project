import Ionicons from '@expo/vector-icons/Ionicons';
import { Card, colors as C, commas, H, nextTierOf, Note, pct, Row, Screen, TIERS, useBiz, won, type Job } from '@matgim/core';
import { router } from 'expo-router';
import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

const day = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
const md = (iso: string) => new Date(iso).toLocaleDateString('ko-KR', { month: 'long', day: 'numeric', weekday: 'short' });

export default function Settle() {
  const { shop, jobs, tier, stats } = useBiz();
  // 0 = 이번 달, -1 = 지난달 …
  const [off, setOff] = useState(0);
  if (!shop) return null;
  const paid = jobs.filter((j): j is Job & { payment: NonNullable<Job['payment']> } => !!j.payment).sort((a, b) => b.payment.paidAt.localeCompare(a.payment.paidAt));
  const today = day(new Date());
  const upcoming = paid.filter((j) => day(new Date(j.payment.payoutOn)) >= today);
  const nextDate = upcoming.map((j) => j.payment.payoutOn).sort()[0];
  const nextSum = upcoming.filter((j) => j.payment.payoutOn === nextDate).reduce((a, j) => a + j.payment.payout, 0);
  const now = new Date();
  const base = new Date(now.getFullYear(), now.getMonth() + off, 1);
  const month = base.getMonth();
  const inMonth = (iso: string) => {
    const d = new Date(iso);
    return d.getFullYear() === base.getFullYear() && d.getMonth() === month;
  };
  const thisMonth = paid.filter((j) => inMonth(j.payment.paidAt));
  const oldest = paid.length ? new Date(paid[paid.length - 1].payment.paidAt) : now;
  const canPrev = base > new Date(oldest.getFullYear(), oldest.getMonth(), 1);
  const monthName = `${base.getFullYear() !== now.getFullYear() ? `${base.getFullYear()}년 ` : ''}${month + 1}월`;
  const waitList = thisMonth.filter((j) => day(new Date(j.payment.payoutOn)) >= today);
  const doneList = thisMonth.filter((j) => day(new Date(j.payment.payoutOn)) < today);
  const sum = (k: 'total' | 'fee' | 'payout') => thisMonth.reduce((a, j) => a + j.payment[k], 0);
  const ptSum = thisMonth.reduce((a, j) => a + (j.payment.usedPoints ?? 0), 0);
  const gold = TIERS[TIERS.length - 1];
  const saved = sum('total') * (tier.rate - gold.rate);
  const next = nextTierOf(stats);
  const acc = shop.bankAccount;

  return (
    <Screen tabs title="정산">
      <Card tone="dark">
        <Text style={s.k}>{nextDate ? `다음 입금 · ${md(nextDate)}` : '다음 입금'}</Text>
        <Text style={s.big}>{won(nextSum)}</Text>
        <Text style={s.sub}>
          {tier.payoutText} · {acc.bank} {acc.account.slice(-4).padStart(8, '*')} ({acc.holder})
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
        <Row k={`맡김 결제 ${thisMonth.length}건`} v={won(sum('total'))} />
        {ptSum ? <Row k="└ 그중 손님 포인트 (맡김 부담)" v={won(ptSum)} tone="mut" /> : null}
        <Row k={off === 0 ? `맡김 수수료 (${tier.name} ${pct(tier.rate)})` : '맡김 수수료'} v={`− ${won(sum('fee'))}`} tone="mut" />
        <View style={s.hr} />
        <Row k="입금액" v={won(sum('payout'))} strong />
        <Note>카드 결제 수수료(결제대행사)는 계약이 끝나면 이 표에 따로 나와요. 입점비·월 사용료는 없어요.</Note>
      </Card>

      {off === 0 && tier.id !== 'gold' && sum('total') > 0 ? (
        <Card tone="acc">
          <Text style={s.tipT}>골드였다면 이번 달 수수료 {won(saved)} 아꼈어요</Text>
          <Text style={s.tipB}>{next ? `${next.tier.name}까지 ${next.needs.join(', ')} 남았어요. 가게 QR로 단골을 모아 보세요.` : ''}</Text>
        </Card>
      ) : null}

      {thisMonth.length ? (
        <>
          {waitList.length ? <H sub={`${waitList.length}건 · ${won(waitList.reduce((a, j) => a + j.payment.payout, 0))}`}>입금 예정</H> : null}
          {waitList.map((j) => (
            <PayRow key={j.id} j={j} wait />
          ))}
          {doneList.length ? <H sub={`${doneList.length}건`}>입금 끝</H> : null}
          {doneList.map((j) => (
            <PayRow key={j.id} j={j} />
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

function PayRow({ j, wait }: { j: Job & { payment: NonNullable<Job['payment']> }; wait?: boolean }) {
  return (
    <Card onPress={() => router.push({ pathname: '/job/[id]', params: { id: j.id } })} label={`${j.item || j.service} 입금 ${won(j.payment.payout)}`}>
      <View style={s.line}>
        <Text style={s.item} numberOfLines={1}>
          {j.item || j.service}
        </Text>
        <Text style={[s.amt, wait && { color: C.accText }]}>{won(j.payment.payout)}</Text>
      </View>
      <Text style={s.meta}>
        {j.service} · 결제 {won(j.payment.total)}{j.payment.usedPoints ? ` (포인트 ${commas(j.payment.usedPoints)}P 포함)` : ''} · 수수료 {won(j.payment.fee)} ({pct(j.payment.rate)})
      </Text>
      <Text style={s.meta}>
        {wait ? `${md(j.payment.payoutOn)} 입금 예정` : `${md(j.payment.payoutOn)} 입금됨`} · 결제 {md(j.payment.paidAt)}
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
