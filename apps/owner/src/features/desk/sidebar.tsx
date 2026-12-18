import Ionicons from '@expo/vector-icons/Ionicons';
import { colors as C, industryOf, pendingExtra, quoteOn, quoteView, useAuth, useBiz, useChat } from '@matgim/core';
import { router, usePathname, type Href } from 'expo-router';
import type { Hov } from './bars';
import { ownerInbox, useSeenAt } from '@/features/inbox';
import { Image, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

type Icon = keyof typeof Ionicons.glyphMap;
type Nav = { href: Href; title: string; icon: Icon; on: (p: string) => boolean; badge?: number; warn?: boolean };

/** PC 왼쪽 메뉴. 가게 이름 · 메뉴 · 바로 가기. 폰에서는 아래 탭이 이 역할을 한다. */
export function Sidebar() {
  const { shop, jobs, bookings, reviews, tier, profile, demoSwitch, quotes } = useBiz();
  const { auth } = useAuth();
  const path = usePathname();
  const chat = useChat();
  const seenAt = useSeenAt(shop?.id);
  if (!shop) return null;
  const fresh = ownerInbox(jobs, bookings, reviews).filter((n) => n.at > seenAt).length;
  const asks = bookings.filter((b) => b.status === 'requested').length;
  const waiting = jobs.filter((j) => j.stage < 4 && pendingExtra(j)).length;
  const open = jobs.filter((j) => j.stage < 4).length;
  const unreplied = reviews.filter((r) => !r.reply && r.report?.status !== 'hidden').length;
  const quoteAsks = quotes.filter((q) => quoteView(q) === 'requested').length;

  const nav: Nav[] = [
    { href: '/', title: '대시보드', icon: 'grid-outline', on: (p) => p === '/' },
    { href: '/board', title: '맡은 일', icon: 'clipboard-outline', on: (p) => p.startsWith('/board') || p.startsWith('/job') || p === '/walkin', badge: waiting || open, warn: waiting > 0 },
    { href: '/bookings', title: '예약', icon: 'calendar-outline', on: (p) => p.startsWith('/booking'), badge: asks, warn: asks > 0 },
    ...(quoteOn(shop) || quotes.length
      ? [{ href: '/quotes' as Href, title: '견적', icon: 'document-text-outline' as Icon, on: (p: string) => p.startsWith('/quote'), badge: quoteAsks, warn: quoteAsks > 0 }]
      : []),
    { href: '/chats', title: '문의', icon: 'chatbubbles-outline', on: (p) => p.startsWith('/chat'), badge: chat.unread, warn: chat.unread > 0 },
    { href: '/settle', title: '정산', icon: 'wallet-outline', on: (p) => p.startsWith('/settle') },
    { href: '/profile', title: '가게 꾸미기', icon: 'color-palette-outline', on: (p) => p.startsWith('/profile') || p.startsWith('/review'), badge: unreplied, warn: unreplied > 0 },
    { href: '/customers', title: '손님 장부', icon: 'people-outline', on: (p) => p.startsWith('/customer') },
    { href: '/inbox', title: '알림', icon: 'notifications-outline', on: (p) => p === '/inbox', badge: fresh },
    { href: '/shop', title: '내 가게', icon: 'storefront-outline', on: (p) => p.startsWith('/shop') || p === '/qr' || p === '/demo-industry' },
  ];

  return (
    <View style={s.side}>
      <ScrollView contentContainerStyle={s.inner}>
        <View style={s.brand}>
          <View style={s.mark}>
            <Image source={require('../../../assets/images/mark-white.png')} style={s.markImg} accessibilityLabel="맡김" />
          </View>
          <Text style={s.brandT}>맡김 사장님</Text>
        </View>

        <Pressable onPress={() => router.navigate('/shop')} style={({ pressed }) => [s.shop, pressed && { opacity: 0.85 }]} accessibilityRole="button" accessibilityLabel={`${shop.name} 내 가게`}>
          <View style={s.logo}>
            {profile.logoUri ? <Image source={{ uri: profile.logoUri }} style={s.logoImg} /> : <Text style={s.logoT}>{shop.name.slice(0, 1)}</Text>}
          </View>
          <View style={{ flex: 1, gap: 1 }}>
            <Text style={s.shopN} numberOfLines={1}>
              {shop.name}
            </Text>
            <Text style={s.shopM} numberOfLines={1}>
              {industryOf(shop.industry).name} · {tier.name} {Math.round(tier.rate * 1000) / 10}%
            </Text>
          </View>
        </Pressable>

        <View style={s.nav} accessibilityRole="menu">
          {nav.map((n) => {
            const on = n.on(path);
            return (
              <Pressable
                key={n.title}
                onPress={() => router.navigate(n.href)}
                style={({ pressed, hovered }: Hov) => [s.item, (hovered || pressed) && !on && s.itemHover, on && s.itemOn]}
                accessibilityRole="menuitem"
                accessibilityState={{ selected: on }}
                accessibilityLabel={n.badge ? `${n.title} ${n.badge}` : n.title}>
                <Ionicons name={on ? (n.icon.replace('-outline', '') as Icon) : n.icon} size={19} color={on ? C.accText : C.mut} />
                <Text style={[s.itemT, on && s.itemTOn]}>{n.title}</Text>
                {n.badge ? (
                  <View style={[s.badge, n.warn && s.badgeWarn]}>
                    <Text style={[s.badgeT, n.warn && s.badgeTWarn]}>{n.badge}</Text>
                  </View>
                ) : null}
              </Pressable>
            );
          })}
        </View>

        <View style={{ flex: 1 }} />

        <View style={s.quick}>
          <Text style={s.quickK}>바로 가기</Text>
          <Quick icon="qr-code-outline" title="가게 QR" href="/qr" />
          <Quick icon="phone-portrait-outline" title="손님 화면 미리보기" href="/profile/preview" />
          <Quick icon="walk-outline" title="예약 없이 온 손님 접수" href="/walkin" />
          {auth.demo && demoSwitch ? <Quick icon="swap-horizontal-outline" title="시연 업종 바꾸기" href="/demo-industry" /> : null}
        </View>
        {auth.demo ? <Text style={s.demo}>시연 모드 · 실제 알림·결제 없음</Text> : null}
      </ScrollView>
    </View>
  );
}

function Quick({ icon, title, href }: { icon: Icon; title: string; href: Href }) {
  return (
    <Pressable onPress={() => router.push(href)} style={({ pressed, hovered }: Hov) => [s.q, (hovered || pressed) && s.itemHover]} accessibilityRole="button">
      <Ionicons name={icon} size={16} color={C.mut} />
      <Text style={s.qT}>{title}</Text>
    </Pressable>
  );
}

const s = StyleSheet.create({
  side: { width: 244, borderRightWidth: 1, borderRightColor: C.line, backgroundColor: '#fbfbfc' },
  inner: { flexGrow: 1, padding: 16, gap: 18 },
  brand: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 6, paddingTop: 6 },
  mark: { width: 28, height: 28, borderRadius: 8, backgroundColor: C.acc, alignItems: 'center', justifyContent: 'center' },
  markImg: { width: 19, height: 19 },
  brandT: { fontSize: 16, fontWeight: '800', color: C.ink, letterSpacing: -0.3 },
  shop: { flexDirection: 'row', alignItems: 'center', gap: 10, padding: 10, borderRadius: 14, backgroundColor: '#fff', borderWidth: 1, borderColor: C.line },
  logo: { width: 38, height: 38, borderRadius: 19, backgroundColor: C.ink, alignItems: 'center', justifyContent: 'center', overflow: 'hidden' },
  logoImg: { width: '100%', height: '100%' },
  logoT: { color: '#fff', fontWeight: '800', fontSize: 15 },
  shopN: { fontSize: 14, fontWeight: '800', color: C.ink },
  shopM: { fontSize: 12, color: C.mut },
  nav: { gap: 2 },
  item: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 12, paddingVertical: 10, borderRadius: 10 },
  itemHover: { backgroundColor: '#f0f0f3' },
  itemOn: { backgroundColor: C.accSoft },
  itemT: { flex: 1, fontSize: 15, fontWeight: '600', color: C.ink },
  itemTOn: { color: C.accText, fontWeight: '800' },
  badge: { minWidth: 22, height: 20, borderRadius: 10, paddingHorizontal: 6, backgroundColor: '#ececf0', alignItems: 'center', justifyContent: 'center' },
  badgeWarn: { backgroundColor: C.acc },
  badgeT: { fontSize: 12, fontWeight: '800', color: C.mut },
  badgeTWarn: { color: '#fff' },
  quick: { gap: 2, borderTopWidth: 1, borderTopColor: C.line, paddingTop: 12 },
  quickK: { fontSize: 12, fontWeight: '700', color: C.mut, paddingHorizontal: 12, paddingBottom: 4 },
  q: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 12, paddingVertical: 8, borderRadius: 8 },
  qT: { fontSize: 13, color: C.ink, fontWeight: '600' },
  demo: { fontSize: 11, color: C.mut, paddingHorizontal: 12 },
});
