import { Card, colors as C, H, nextTierOf, Note, pct, Row, Screen, TIERS, useBiz, won, type Job } from '@matgim/core';
import { StyleSheet, Text, View } from 'react-native';

const day = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
const md = (iso: string) => new Date(iso).toLocaleDateString('ko-KR', { month: 'long', day: 'numeric', weekday: 'short' });

export default function Settle() {
  const { shop, jobs, tier, stats } = useBiz();
  if (!shop) return null;
  const paid = jobs.filter((j): j is Job & { payment: NonNullable<Job['payment']> } => !!j.payment).sort((a, b) => b.payment.paidAt.localeCompare(a.payment.paidAt));
  const today = day(new Date());
  const upcoming = paid.filter((j) => day(new Date(j.payment.payoutOn)) >= today);
  const nextDate = upcoming.map((j) => j.payment.payoutOn).sort()[0];
  const nextSum = upcoming.filter((j) => j.payment.payoutOn === nextDate).reduce((a, j) => a + j.payment.payout, 0);
  const month = new Date().getMonth();
  const thisMonth = paid.filter((j) => new Date(j.payment.paidAt).getMonth() === month);
  const sum = (k: 'total' | 'fee' | 'payout') => thisMonth.reduce((a, j) => a + j.payment[k], 0);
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

      <H sub={`${month + 1}월 1일부터 오늘까지`}>이번 달</H>
      <Card>
        <Row k={`맡김 결제 ${thisMonth.length}건`} v={won(sum('total'))} />
        <Row k={`맡김 수수료 (${tier.name} ${pct(tier.rate)})`} v={`− ${won(sum('fee'))}`} tone="mut" />
        <View style={s.hr} />
        <Row k="입금액" v={won(sum('payout'))} strong />
        <Note>카드 결제 수수료(결제대행사)는 계약이 끝나면 이 표에 따로 나와요. 입점비·월 사용료는 없어요.</Note>
      </Card>

      {tier.id !== 'gold' && sum('total') > 0 ? (
        <Card tone="acc">
          <Text style={s.tipT}>골드였다면 이번 달 수수료 {won(saved)} 아꼈어요</Text>
          <Text style={s.tipB}>{next ? `${next.tier.name}까지 ${next.needs.join(', ')} 남았어요. 가게 QR로 단골을 모아 보세요.` : ''}</Text>
        </Card>
      ) : null}

      <H>입금 내역</H>
      {paid.length ? (
        paid.map((j) => (
          <Card key={j.id}>
            <View style={s.line}>
              <Text style={s.item} numberOfLines={1}>
                {j.item || j.service}
              </Text>
              <Text style={s.amt}>{won(j.payment.payout)}</Text>
            </View>
            <Text style={s.meta}>
              결제 {won(j.payment.total)} · 수수료 {won(j.payment.fee)} ({pct(j.payment.rate)}) · {md(j.payment.payoutOn)} 입금
            </Text>
          </Card>
        ))
      ) : (
        <Card tone="soft">
          <Text style={s.empty}>아직 맡김으로 받은 결제가 없어요.</Text>
        </Card>
      )}
    </Screen>
  );
}

const s = StyleSheet.create({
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
