import Ionicons from '@expo/vector-icons/Ionicons';
import { colors as C, commas, INVITE_RULES, maskKrPhone, Note, openSiteDoc, Screen, SUPPORT, useAuth, useChat, useMarket } from '@matgim/core';
import * as Linking from 'expo-linking';
import { router, type Href } from 'expo-router';
import { useEffect, useState, type ReactNode } from 'react';
import { Pressable, StyleSheet, Switch, Text, View } from 'react-native';

import { notify, run, toast } from '@/features/notify';
import { inboxOf } from '@/features/inbox';
import type { Icon } from '@/features/parts';

/** 내 정보: 번호 · 지역 · 포인트 · 내 후기 · 약관 · 로그아웃 */
export default function Me() {
  const { user, auth } = useAuth();
  const { me, region, points, reviews, jobs, bookings, demo, likes, recent, seenAt, shopOf, blocked } = useMarket();
  const chat = useChat();
  const unread = inboxOf(jobs, bookings, shopOf).filter((n) => n.at > seenAt).length;
  const paid = jobs.filter((j) => j.payment).sort((a, b) => (b.payment?.paidAt ?? '').localeCompare(a.payment?.paidAt ?? ''));
  const phone = user?.phone || me;
  const [mkt, setMkt] = useState<{ agreed: boolean; at?: string } | null>(null);
  useEffect(() => {
    let alive = true;
    auth.marketing().then((m) => alive && setMkt(m)).catch(() => alive && setMkt({ agreed: false }));
    return () => {
      alive = false;
    };
  }, [auth, user?.id]);
  const toggleMkt = (v: boolean) => {
    void run(async () => {
      const r = await auth.setMarketing(v);
      if (!r.ok) return notify('혜택 알림', r.message);
      const at = new Date().toISOString();
      setMkt({ agreed: v, at });
      toast(v ? '혜택 알림을 받아요' : '혜택 알림을 받지 않아요', `${at.slice(0, 10).replace(/-/g, '.')}에 바꿨어요.`);
    });
  };
  const reset = () =>
    run(async () => {
      await demo.reset();
      toast('시연을 처음 상태로 돌렸어요');
      router.replace('/');
    });

  return (
    <Screen tabs>
      <Text style={s.h} accessibilityRole="header">
        내 정보
      </Text>
      <View style={s.prof}>
        <View style={s.av}>
          <Ionicons name="person" size={26} color={C.accText} />
        </View>
        <View style={{ flex: 1 }}>
          <Text style={s.phone}>{phone ? maskKrPhone(phone) : '번호 없음'}</Text>
          <Text style={s.sub}>맡긴 일 {jobs.length}건 · 후기 {reviews.length}개</Text>
        </View>
      </View>

      <Pressable onPress={() => router.push('/points')} style={s.pt} accessibilityRole="button" accessibilityLabel={`포인트 ${points}P 내역 보기`}>
        <View style={{ flex: 1 }}>
          <Text style={s.ptK}>포인트</Text>
          <Text style={s.ptV}>{commas(points)}P</Text>
        </View>
        <Text style={s.ptL}>내역 ›</Text>
      </Pressable>

      <View style={s.tiles}>
        <Tile icon="heart" n={likes.length} label="찜한 가게" onPress={() => router.push({ pathname: '/saved', params: { tab: 'like' } })} />
        <Tile icon="time" n={recent.length} label="최근 본" onPress={() => router.push({ pathname: '/saved', params: { tab: 'recent' } })} />
        <Tile icon="star" n={reviews.length} label="내 후기" onPress={() => router.push('/my-reviews')} />
        <Tile icon="notifications" n={unread} label="새 알림" onPress={() => router.push('/inbox')} hot={unread > 0} />
      </View>

      <Group title="이용">
        <Item icon="gift-outline" title="친구 초대" value={`둘 다 ${commas(INVITE_RULES.reward)}P`} href="/invite" />
        <Item icon="location-outline" title="지역" value={region} href="/region" />
        <Item icon="chatbubble-ellipses-outline" title="가게에 문의한 것" value={chat.unread ? `새 답 ${chat.unread}` : chat.threads.length ? `${chat.threads.length}곳` : undefined} href="/chats" />
        <Item icon="receipt-outline" title="맡긴 일" href="/jobs" />
        <Item icon="calendar-outline" title="예약" href="/bookings" />
        <Item icon="document-outline" title="최근 영수증" value={paid[0] ? shopOf(paid[0].shopId)?.shop.name : '아직 없어요'} href={paid[0] ? { pathname: '/receipt/[id]', params: { id: paid[0].id } } : undefined} />
        <Item icon="person-remove-outline" title="차단한 사용자" value={blocked.length ? `${blocked.length}명` : undefined} href="/blocked" last />
      </Group>

      <Group title="알림">
        <Item icon="notifications-outline" title="진행 알림" value="카카오 알림톡 · 문자" />
        <View style={s.item}>
          <Ionicons name="megaphone-outline" size={20} color={C.mut} />
          <Text style={s.iT}>혜택·이벤트 알림</Text>
          <Switch value={!!mkt?.agreed} disabled={!mkt} onValueChange={toggleMkt} accessibilityLabel="혜택·이벤트 알림 받기" />
        </View>
      </Group>
      <Note>
        진행 알림은 사장님이 접수하거나, 추가 작업을 묻거나, 다 끝났을 때 보내는 꼭 필요한 알림이라 끌 수 없어요. 혜택·이벤트 알림은 언제든 끄고 켤 수 있어요
        {mkt?.at ? ` (${mkt.agreed ? '받기' : '안 받기'} · ${mkt.at.slice(0, 10).replace(/-/g, '.')})` : ''}.
      </Note>

      <Group title="약관 · 고객센터">
        <Item icon="document-text-outline" title="맡김 이용약관" onPress={() => openSiteDoc('terms')} />
        <Item icon="shield-checkmark-outline" title="개인정보 처리방침" onPress={() => openSiteDoc('privacy-policy')} />
        <Item icon="return-down-back-outline" title="취소·환불 규정" onPress={() => openSiteDoc('refund')} />
        <Item icon="card-outline" title="전자금융거래 이용약관" href={{ pathname: '/doc/[id]', params: { id: 'finance' } }} />
        <Item icon="call-outline" title="고객센터" value={SUPPORT.phone} onPress={() => Linking.openURL(`tel:${SUPPORT.phone.replace(/\D/g, '')}`)} last />
      </Group>

      {auth.demo ? (
        <Group title="시연">
          <Item icon="refresh-outline" title="시연 처음부터 다시" value="가게·맡긴 일·포인트" onPress={reset} last />
        </Group>
      ) : null}

      <Pressable onPress={() => auth.signOut()} style={s.out} accessibilityRole="button" accessibilityLabel="로그아웃">
        <Text style={s.outT}>로그아웃</Text>
      </Pressable>
      <Pressable onPress={() => router.push('/account-delete')} style={s.del} accessibilityRole="button" accessibilityLabel="회원 탈퇴">
        <Text style={s.delT}>회원 탈퇴</Text>
      </Pressable>
    </Screen>
  );
}

function Group({ title, children }: { title: string; children: ReactNode }) {
  return (
    <View style={{ gap: 6 }}>
      <Text style={s.gT}>{title}</Text>
      <View style={s.g}>{children}</View>
    </View>
  );
}

function Tile({ icon, n, label, onPress, hot }: { icon: Icon; n: number; label: string; onPress: () => void; hot?: boolean }) {
  return (
    <Pressable onPress={onPress} style={({ pressed }) => [s.tile, pressed && { opacity: 0.85 }]} accessibilityRole="button" accessibilityLabel={`${label} ${n}`}>
      <Ionicons name={icon} size={20} color={hot ? '#e03131' : C.accText} />
      <Text style={s.tileN}>{n}</Text>
      <Text style={s.tileL}>{label}</Text>
    </Pressable>
  );
}

function Item({ icon, title, value, href, onPress, last }: { icon: Icon; title: string; value?: string; href?: Href; onPress?: () => void; last?: boolean }) {
  const tap = onPress ?? (href ? () => router.push(href) : undefined);
  return (
    <Pressable onPress={tap} disabled={!tap} style={[s.item, !last && s.itemLine]} accessibilityRole={tap ? 'button' : undefined}>
      <Ionicons name={icon} size={20} color={C.mut} />
      <Text style={s.iT}>{title}</Text>
      {value ? (
        <Text style={s.iV} numberOfLines={1}>
          {value}
        </Text>
      ) : null}
      {tap ? <Ionicons name="chevron-forward" size={16} color="#b4b6bc" /> : null}
    </Pressable>
  );
}

const s = StyleSheet.create({
  h: { fontSize: 26, fontWeight: '800', color: C.ink, letterSpacing: -0.5 },
  prof: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  av: { width: 52, height: 52, borderRadius: 26, backgroundColor: C.accSoft, alignItems: 'center', justifyContent: 'center' },
  phone: { fontSize: 18, fontWeight: '800', color: C.ink },
  sub: { fontSize: 13, color: C.mut, marginTop: 2 },
  pt: { flexDirection: 'row', alignItems: 'center', backgroundColor: C.ink, borderRadius: 16, padding: 16 },
  ptK: { fontSize: 13, color: '#c9cbd0', fontWeight: '600' },
  ptV: { fontSize: 24, color: '#fff', fontWeight: '800' },
  ptL: { fontSize: 14, color: '#fff', fontWeight: '700' },
  tiles: { flexDirection: 'row', gap: 8 },
  tile: { flex: 1, alignItems: 'center', gap: 2, backgroundColor: '#fff', borderWidth: 1, borderColor: C.line, borderRadius: 16, paddingVertical: 12 },
  tileN: { fontSize: 18, fontWeight: '800', color: C.ink },
  tileL: { fontSize: 12, color: C.mut, fontWeight: '600' },
  gT: { fontSize: 13, fontWeight: '700', color: C.mut },
  g: { borderWidth: 1, borderColor: C.line, borderRadius: 16, paddingHorizontal: 14 },
  item: { flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 52 },
  itemLine: { borderBottomWidth: 1, borderBottomColor: C.line },
  iT: { flex: 1, fontSize: 15, color: C.ink },
  iV: { fontSize: 14, color: C.mut, maxWidth: 180 },
  out: { alignSelf: 'center', paddingVertical: 12, paddingHorizontal: 20 },
  outT: { fontSize: 14, color: C.mut, textDecorationLine: 'underline' },
  del: { alignSelf: 'center', paddingVertical: 6, paddingHorizontal: 20, marginTop: -10 },
  delT: { fontSize: 13, color: '#9a9ca3' },
});
