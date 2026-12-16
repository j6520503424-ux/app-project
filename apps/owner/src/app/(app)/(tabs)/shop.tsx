import { Btn, Card, colors as C, formatBizNo, formatTel, H, industryOf, maskKrPhone, nextTierOf, pct, Pill, Row, Screen, TIERS, useAuth, useBiz } from '@matgim/core';
import { router } from 'expo-router';
import { StyleSheet, Text, View } from 'react-native';

export default function MyShop() {
  const { shop, tier, stats } = useBiz();
  const { auth, user } = useAuth();
  if (!shop) return null;
  const next = nextTierOf(stats);
  return (
    <Screen tabs title="내 가게">
      <Card>
        <View style={s.head}>
          <Text style={s.name}>{shop.name}</Text>
          <Pill text={industryOf(shop.industry).name} />
        </View>
        <Text style={s.meta}>
          {shop.address} {shop.addressDetail}
        </Text>
        <Text style={s.meta}>{formatTel(shop.phone)}</Text>
      </Card>

      <Card tone="dark">
        <View style={s.head}>
          <Text style={s.tierN}>{tier.name} 등급</Text>
          <Text style={s.tierR}>수수료 {pct(tier.rate)}</Text>
        </View>
        <Text style={s.tierS}>{tier.payoutText}</Text>
        <View style={s.stats}>
          <Text style={s.stat}>단골 {stats.regulars}명</Text>
          <Text style={s.stat}>후기 {stats.reviews}개</Text>
        </View>
        {next ? (
          <>
            <View style={s.bar}>
              <View style={[s.fill, { width: `${Math.round(next.progress * 100)}%` }]} />
            </View>
            <Text style={s.tierS}>
              {next.tier.name}까지 {next.needs.join(', ')} · 되면 수수료 {pct(next.tier.rate)}
            </Text>
          </>
        ) : (
          <Text style={s.tierS}>가장 높은 등급이에요. 동네 목록 위쪽에 보여요.</Text>
        )}
      </Card>

      <Btn label="가게 QR 보기 · 단골 모으기" onPress={() => router.push('/qr')} />

      <H sub="단골은 가게 QR이나 맡김 알림으로 연결된 손님, 후기는 맡김 결제 뒤 남긴 후기예요.">등급표</H>
      <Card>
        {TIERS.map((t) => (
          <View key={t.id} style={[s.trow, t.id === tier.id && s.trowOn]}>
            <Text style={[s.tname, t.id === tier.id && s.on]}>{t.name}</Text>
            <Text style={s.tcond}>{t.regulars ? `단골 ${t.regulars}명${t.reviews ? ` + 후기 ${t.reviews}개` : ''}` : '처음 시작'}</Text>
            <Text style={[s.trate, t.id === tier.id && s.on]}>{pct(t.rate)}</Text>
          </View>
        ))}
      </Card>

      <H>사업자·정산</H>
      <Card>
        <Row k="사업자등록번호" v={formatBizNo(shop.bizNo)} />
        <Row k="대표자" v={shop.ownerName} />
        <Row k="정산 계좌" v={`${shop.bankAccount.bank} ${shop.bankAccount.account.slice(-4).padStart(8, '*')}`} />
        <Row k="통장 사본" v={shop.bankAccount.bankbookUri ? '등록됨' : '없음 · 올려 주세요'} tone={shop.bankAccount.bankbookUri ? undefined : 'acc'} />
      </Card>
      <Btn label="가게 정보 고치기" kind="line" onPress={() => router.push('/shop-edit')} />

      <H>로그인</H>
      <Card tone="soft">
        <Row k="휴대폰" v={user?.phone ? maskKrPhone(user.phone) : '번호 없음'} />
        {auth.demo ? <Row k="모드" v="시연 (실제 알림·결제 없음)" tone="mut" /> : null}
      </Card>
      <Btn label="로그아웃" kind="ghost" onPress={() => auth.signOut()} />
    </Screen>
  );
}

const s = StyleSheet.create({
  head: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8 },
  name: { fontSize: 20, fontWeight: '800', color: C.ink, flexShrink: 1 },
  meta: { fontSize: 14, color: C.mut, lineHeight: 20 },
  tierN: { fontSize: 20, fontWeight: '800', color: '#fff' },
  tierR: { fontSize: 16, fontWeight: '700', color: '#ffb48a' },
  tierS: { fontSize: 13, color: '#c9cbd1', lineHeight: 19 },
  stats: { flexDirection: 'row', gap: 14 },
  stat: { fontSize: 15, fontWeight: '700', color: '#fff' },
  bar: { height: 8, borderRadius: 4, backgroundColor: '#3a3c44', overflow: 'hidden', marginTop: 4 },
  fill: { height: 8, borderRadius: 4, backgroundColor: C.acc },
  trow: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 8, paddingHorizontal: 8, borderRadius: 10 },
  trowOn: { backgroundColor: C.accSoft },
  tname: { width: 40, fontSize: 15, fontWeight: '700', color: C.ink },
  tcond: { flex: 1, fontSize: 14, color: C.mut },
  trate: { fontSize: 15, fontWeight: '800', color: C.ink },
  on: { color: C.accText },
});
