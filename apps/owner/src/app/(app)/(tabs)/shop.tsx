import Ionicons from '@expo/vector-icons/Ionicons';
import { colors as C, formatBizNo, formatTel, hoursSummary, industryOf, maskKrPhone, nextTierOf, Note, openSiteDoc, pct, promoLeft, Screen, SITE_URL, SUPPORT, TIERS, useAuth, useBiz } from '@matgim/core';
import * as Linking from 'expo-linking';
import { router, type Href } from 'expo-router';
import { Image, Pressable, StyleSheet, Text, View } from 'react-native';

type Icon = keyof typeof Ionicons.glyphMap;

export default function MyShop() {
  const { shop, tier, stats, profile, demoSwitch } = useBiz();
  const { auth, user } = useAuth();
  if (!shop) return null;
  const next = nextTierOf(stats);
  const ind = industryOf(shop.industry);
  const acc = shop.bankAccount;
  const area = shop.address.split(' ').slice(0, 3).join(' ');
  const ti = TIERS.findIndex((t) => t.id === tier.id);

  return (
    <Screen tabs title="내 가게">
      {/* 가게 머리 */}
      <Pressable onPress={() => router.push('/shop-edit')} style={({ pressed }) => [s.head, pressed && { opacity: 0.85 }]} accessibilityRole="button" accessibilityLabel="가게 정보 고치기">
        <View style={s.logo}>
          {profile.logoUri ? <Image source={{ uri: profile.logoUri }} style={s.logoImg} accessibilityLabel="로고" /> : <Text style={s.logoT}>{shop.name.slice(0, 1)}</Text>}
        </View>
        <View style={{ flex: 1, gap: 2 }}>
          <Text style={s.name} numberOfLines={1}>
            {shop.name}
          </Text>
          <Text style={s.meta} numberOfLines={1}>
            {ind.name} · {area}
          </Text>
          <Text style={s.meta}>{formatTel(shop.phone)}</Text>
        </View>
        <Ionicons name="chevron-forward" size={18} color={C.mut} />
      </Pressable>

      {/* 등급 */}
      <View style={s.tier}>
        <View style={s.tierTop}>
          <View>
            <Text style={s.tierK}>내 등급</Text>
            <Text style={s.tierN}>{tier.name}</Text>
          </View>
          <View style={{ alignItems: 'flex-end' }}>
            <Text style={s.tierK}>수수료 (카드 포함)</Text>
            <Text style={s.tierR}>{pct(tier.rate)}</Text>
          </View>
        </View>
        <Text style={s.tierS}>{tier.payoutText}</Text>
        {tier.promo ? (
          <View style={s.promo}>
            {tier.promo.founding ? (
              <>
                <Text style={s.promoT}>🏁 창립 가게 {tier.promo.founding}호 · 맡김 수수료 0원 · {promoLeft(tier.promo)}</Text>
                <Text style={s.promoS}>카드 수수료 {pct(tier.promo.rate)}만 받아요. 맡김 몫은 받지 않아요.</Text>
              </>
            ) : (
              <Text style={s.promoT}>🎁 사전 신청 혜택 · 수수료 {pct(tier.promo.rate)} · {promoLeft(tier.promo)}</Text>
            )}
            <Text style={s.promoS}>혜택이 끝나면 아래 등급 요율이 적용돼요. 등급 요율이 더 낮아지면 그때부터 낮은 쪽으로 받아요.</Text>
          </View>
        ) : null}

        {/* 등급 사다리 */}
        <View style={s.ladder}>
          {TIERS.map((t, i) => (
            <View key={t.id} style={s.step}>
              <View style={s.stepLineWrap}>
                <View style={[s.stepLine, { opacity: i === 0 ? 0 : 1 }, i <= ti && s.stepLineOn]} />
                <View style={[s.stepDot, i <= ti && s.stepDotOn, i === ti && s.stepDotCur]} />
                <View style={[s.stepLine, { opacity: i === TIERS.length - 1 ? 0 : 1 }, i < ti && s.stepLineOn]} />
              </View>
              <Text style={[s.stepT, i === ti && { color: '#fff' }]}>{t.name}</Text>
              <Text style={[s.stepR, i === ti && { color: '#ffb48a' }]}>{pct(t.rate)}</Text>
            </View>
          ))}
        </View>

        {next ? (
          <View style={s.goal}>
            <Text style={s.goalT}>{`${next.tier.name}까지 · 되면 ${next.tier.perk}`}</Text>
            <Meter label="단골" have={stats.regulars} need={next.tier.regulars} unit="명" />
            {next.tier.reviews ? <Meter label="후기" have={stats.reviews} need={next.tier.reviews} unit="개" /> : null}
          </View>
        ) : (
          <Text style={s.goalT}>가장 높은 등급이에요. 가게에 맡김 인증 배지가 붙어요.</Text>
        )}
      </View>

      {/* 바로가기 */}
      <View style={s.quick}>
        <Quick icon="qr-code-outline" label="가게 QR" href="/qr" />
        <Quick icon="eye-outline" label="손님 화면" href="/profile/preview" />
        <Quick icon="people-outline" label="손님 장부" href="/customers" />
        <Quick icon="notifications-outline" label="알림" href="/inbox" />
      </View>

      <Group title="가게 운영">
        <Item icon="storefront-outline" title="가게 정보" value={`${shop.name} · ${formatTel(shop.phone)}`} href="/shop-edit" />
        <Item icon="time-outline" title="영업시간" value={hoursSummary(profile.hours)[0] ?? ''} href="/profile/hours" />
        <Item icon="calendar-outline" title="예약 설정" value={`바로 확정 · ${profile.booking.slot}분`} href="/booking-settings" />
        <Item icon="remove-circle-outline" title="시간 막기" value={profile.blocks.length ? `${profile.blocks.length}건` : '없음'} href="/booking-block" last />
      </Group>

      <Group title="사업자 · 정산">
        <Item icon="document-text-outline" title="사업자등록번호" value={formatBizNo(shop.bizNo)} />
        <Item icon="person-outline" title="대표자" value={shop.ownerName} />
        <Item icon="card-outline" title="정산 계좌" value={`${acc.bank} ${acc.account.slice(-4).padStart(8, '*')}`} href="/shop-edit" />
        <Item
          icon="image-outline"
          title="통장 사본"
          value={acc.bankbookUri ? '등록됨' : '올려 주세요'}
          warn={!acc.bankbookUri}
          ok={!!acc.bankbookUri}
          href="/shop-edit"
          last
        />
      </Group>

      <Group title="계정">
        <Item icon="phone-portrait-outline" title="휴대폰" value={user?.phone ? maskKrPhone(user.phone) : '번호 없음'} last={!auth.demo} />
        {auth.demo ? <Item icon="flask-outline" title="모드" value="시연 · 실제 알림·결제 없음" last={!demoSwitch} /> : null}
        {auth.demo && demoSwitch ? <Item icon="swap-horizontal-outline" title="시연 업종" value={ind.name} href="/demo-industry" last /> : null}
      </Group>

      <Group title="약관 · 고객센터">
        <Item icon="document-text-outline" title="사장님 이용약관" onPress={() => openSiteDoc('owner-terms')} />
        <Item icon="shield-checkmark-outline" title="개인정보 처리방침" onPress={() => openSiteDoc('privacy-policy')} />
        <Item icon="return-down-back-outline" title="취소·환불 규정" onPress={() => openSiteDoc('refund')} />
        <Item icon="desktop-outline" title="PC로 쓰기" value={`${SITE_URL.replace(/^https?:\/\//, '')}/owner`} onPress={() => Linking.openURL(`${SITE_URL}/owner/`)} />
        <Item icon="call-outline" title="고객센터" value={SUPPORT.phone} onPress={() => Linking.openURL(`tel:${SUPPORT.phone.replace(/\D/g, '')}`)} last />
      </Group>

      <Pressable onPress={() => auth.signOut()} style={s.out} accessibilityRole="button" accessibilityLabel="로그아웃">
        <Text style={s.outT}>로그아웃</Text>
      </Pressable>
      <Pressable onPress={() => router.push('/account-delete')} style={s.del} accessibilityRole="button" accessibilityLabel="회원 탈퇴">
        <Text style={s.delT}>회원 탈퇴</Text>
      </Pressable>
      <Note>입점비·월 사용료는 없어요. 수수료는 카드 결제 수수료까지 포함한 금액이고, 손님이 맡김으로 결제할 때만 붙어요.</Note>
    </Screen>
  );
}

function Meter({ label, have, need, unit }: { label: string; have: number; need: number; unit: string }) {
  const p = Math.min(1, need ? have / need : 1);
  return (
    <View style={s.meter}>
      <Text style={s.meterK}>{label}</Text>
      <View style={s.meterBar}>
        <View style={[s.meterFill, { width: `${Math.round(p * 100)}%` }]} />
      </View>
      <Text style={s.meterV}>
        <Text style={{ color: '#fff' }}>{have}</Text>/{need}
        {unit}
      </Text>
    </View>
  );
}

function Quick({ icon, label, href }: { icon: Icon; label: string; href: Href }) {
  return (
    <Pressable onPress={() => router.push(href)} style={({ pressed }) => [s.q, pressed && { backgroundColor: '#eeeef1' }]} accessibilityRole="button" accessibilityLabel={label}>
      <Ionicons name={icon} size={22} color={C.ink} />
      <Text style={s.qT}>{label}</Text>
    </Pressable>
  );
}

function Group({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <View style={{ gap: 8 }}>
      <Text style={s.gT}>{title}</Text>
      <View style={s.panel}>{children}</View>
    </View>
  );
}

function Item({ icon, title, value, href, onPress, last, warn, ok }: { icon: Icon; title: string; value?: string; href?: Href; onPress?: () => void; last?: boolean; warn?: boolean; ok?: boolean }) {
  const body = (
    <>
      <Ionicons name={icon} size={19} color={warn ? C.accText : C.ink} />
      <Text style={s.iT}>{title}</Text>
      <Text style={[s.iV, warn && { color: C.accText, fontWeight: '700' }, ok && { color: '#2b8a3e' }]} numberOfLines={1}>
        {value}
      </Text>
      {href || onPress ? <Ionicons name="chevron-forward" size={16} color="#b4b6bc" /> : <View style={{ width: 16 }} />}
    </>
  );
  const st = [s.item, !last && s.itemLine];
  if (onPress)
    return (
      <Pressable onPress={onPress} style={({ pressed }) => [...st, pressed && { opacity: 0.7 }]} accessibilityRole="button" accessibilityLabel={title}>
        {body}
      </Pressable>
    );
  if (!href) return <View style={st}>{body}</View>;
  return (
    <Pressable onPress={() => router.push(href)} style={({ pressed }) => [...st, pressed && { backgroundColor: C.soft }]} accessibilityRole="button" accessibilityLabel={`${title} ${value}`}>
      {body}
    </Pressable>
  );
}

const s = StyleSheet.create({
  head: { flexDirection: 'row', alignItems: 'center', gap: 14 },
  logo: { width: 60, height: 60, borderRadius: 30, backgroundColor: C.ink, alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: C.line, overflow: 'hidden' },
  logoImg: { width: '100%', height: '100%' },
  logoT: { color: '#fff', fontSize: 22, fontWeight: '800' },
  name: { fontSize: 20, fontWeight: '800', color: C.ink, letterSpacing: -0.3 },
  meta: { fontSize: 13, color: C.mut },

  tier: { backgroundColor: C.ink, borderRadius: 20, padding: 18, gap: 6 },
  tierTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-end' },
  tierK: { fontSize: 12, color: '#9a9da5', fontWeight: '600' },
  tierN: { fontSize: 26, fontWeight: '800', color: '#fff', letterSpacing: -0.5 },
  tierR: { fontSize: 26, fontWeight: '800', color: '#ffb48a', letterSpacing: -0.5 },
  tierS: { fontSize: 13, color: '#c9cbd1' },
  promo: { marginTop: 10, padding: 10, borderRadius: 10, backgroundColor: 'rgba(255,180,138,0.14)', gap: 3 },
  promoT: { fontSize: 13, fontWeight: '800', color: '#ffb48a' },
  promoS: { fontSize: 12, color: '#c9cbd1', lineHeight: 17 },
  ladder: { flexDirection: 'row', marginTop: 10 },
  step: { flex: 1, alignItems: 'center', gap: 3 },
  stepLineWrap: { flexDirection: 'row', alignItems: 'center', alignSelf: 'stretch', height: 16 },
  stepLine: { flex: 1, height: 2, backgroundColor: '#3a3c44' },
  stepLineOn: { backgroundColor: C.acc },
  stepDot: { width: 10, height: 10, borderRadius: 5, backgroundColor: '#3a3c44' },
  stepDotOn: { backgroundColor: C.acc },
  stepDotCur: { width: 16, height: 16, borderRadius: 8, borderWidth: 3, borderColor: '#5a3220' },
  stepT: { fontSize: 13, fontWeight: '700', color: '#9a9da5' },
  stepR: { fontSize: 12, color: '#7d8089' },
  goal: { backgroundColor: '#24262c', borderRadius: 14, padding: 12, gap: 8, marginTop: 8 },
  goalT: { fontSize: 13, color: '#e3e4e8', fontWeight: '600', lineHeight: 19 },
  meter: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  meterK: { width: 28, fontSize: 12, color: '#9a9da5', fontWeight: '600' },
  meterBar: { flex: 1, height: 6, borderRadius: 3, backgroundColor: '#3a3c44', overflow: 'hidden' },
  meterFill: { height: 6, borderRadius: 3, backgroundColor: C.acc },
  meterV: { minWidth: 48, textAlign: 'right', fontSize: 12, color: '#9a9da5', fontWeight: '600' },

  quick: { flexDirection: 'row', gap: 8 },
  q: { flex: 1, backgroundColor: C.soft, borderRadius: 14, paddingVertical: 14, alignItems: 'center', gap: 6 },
  qT: { fontSize: 13, fontWeight: '700', color: C.ink },

  gT: { fontSize: 13, fontWeight: '700', color: C.mut, marginTop: 4, marginLeft: 2 },
  panel: { borderWidth: 1, borderColor: C.line, borderRadius: 16, overflow: 'hidden' },
  item: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 14, minHeight: 52, backgroundColor: '#fff' },
  itemLine: { borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: C.line },
  iT: { fontSize: 15, fontWeight: '600', color: C.ink },
  iV: { flex: 1, textAlign: 'right', fontSize: 14, color: C.mut },
  out: { alignItems: 'center', paddingVertical: 14, borderRadius: 14, borderWidth: 1, borderColor: C.line },
  outT: { fontSize: 15, fontWeight: '700', color: C.danger },
  del: { alignSelf: 'center', paddingVertical: 6, paddingHorizontal: 20, marginTop: -6 },
  delT: { fontSize: 13, color: '#9a9ca3' },
});
