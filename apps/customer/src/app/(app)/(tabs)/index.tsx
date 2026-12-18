import Ionicons from '@expo/vector-icons/Ionicons';
import {
  openRefund,
  reviewPointsFor,
  refundLabel,
  byTime, colors as C, commas, dateLabel, DemoBadge, INVITE_RULES, md, pendingExtra, Pill, quoteView, Screen, totalOf, useAuth, useChat, useMarket, withDefaults, won,
  type Booking, type Job, type MarketShop,
} from '@matgim/core';
import { LinearGradient } from 'expo-linear-gradient';
import { router, type Href } from 'expo-router';
import { useState } from 'react';
import { Image, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import { MY_BOOKING } from '@/features/booking';
import { inboxOf } from '@/features/inbox';
import { Empty, IND_ICON, JobPhotoCard, SecHead, type Icon } from '@/features/parts';

const cover = (j: Job, m: MarketShop) => j.photos.find((p) => p.kind === 'before')?.uri ?? withDefaults(m.shop.profile).coverUri;

const UPCOMING: Booking['status'][] = ['proposed', 'requested', 'confirmed'];

type Todo = { key: string; icon: Icon; tone: 'warn' | 'ok' | 'acc'; title: string; amount?: string; sub: string; cta: string; href: Href; thumb?: string };

/** 홈: 내 현황만. 답할 것 · 진행 중인 맡긴 일 · 다가오는 예약 · 다시 맡기기. 가게 찾기·예약은 '가게 찾기' 탭에서. */
export default function Home() {
  const { jobs, bookings, reviews, points, shopOf, seenAt, quotes, refresh } = useMarket();
  const unread = inboxOf(jobs, bookings, shopOf).filter((n) => n.at > seenAt).length;
  const { auth } = useAuth();
  const chat = useChat();
  const [w, setW] = useState(390);
  const active = jobs
    .filter((j) => j.stage < 4)
    .sort((a, b) => Number(!!pendingExtra(b) || b.stage === 3) - Number(!!pendingExtra(a) || a.stage === 3) || b.updatedAt.localeCompare(a.updatedAt));
  const upcoming = bookings.filter((b) => UPCOMING.includes(b.status)).sort(byTime);
  const done = jobs.filter((j) => j.stage >= 4);
  const noReview = done.filter((j) => j.payment && !reviews.some((r) => r.jobId === j.id));

  // 내가 답해야 하는 것
  const todos: Todo[] = [];
  for (const j of active) {
    const m = shopOf(j.shopId);
    const x = pendingExtra(j);
    if (!m) continue;
    if (x) todos.push({ key: 'x' + j.id, icon: 'alert-circle', tone: 'warn', title: x.title, amount: `+${won(x.amount)}`, sub: `추가 작업 동의 · ${m.shop.name}`, thumb: x.photoUri ?? cover(j, m), cta: '답하기', href: { pathname: '/extra/[id]', params: { id: j.id } } });
    else if (j.stage === 3) todos.push({ key: 'p' + j.id, icon: 'card', tone: 'ok', title: '작업이 끝났어요', amount: won(totalOf(j)), sub: `${m.shop.name} · ${j.item}`, thumb: cover(j, m), cta: '결제', href: { pathname: '/pay/[id]', params: { id: j.id } } });
  }
  for (const j of done) {
    const m = shopOf(j.shopId);
    const r = openRefund(j);
    if (m && r && (r.status === 'redo' || r.status === 'declined'))
      todos.push({ key: 'r' + j.id, icon: 'receipt', tone: 'acc', title: refundLabel(r, 'customer').title, amount: won(r.asked), sub: `환불 요청 · ${m.shop.name}`, thumb: cover(j, m), cta: '답하기', href: { pathname: '/job/[id]', params: { id: j.id } } });
  }
  for (const q of quotes.filter((k) => quoteView(k) === 'quoted')) {
    const m = shopOf(q.shopId);
    if (m) todos.push({ key: 'q' + q.id, icon: 'document-text', tone: 'acc', title: `견적 도착 · ${q.title}`, amount: won(q.total ?? 0), sub: `${m.shop.name} · ${md(q.validUntil ?? '')}까지`, thumb: q.photos[0] ?? withDefaults(m.shop.profile).coverUri, cta: '보기', href: { pathname: '/quote/[id]', params: { id: q.id } } });
  }
  for (const b of upcoming.filter((k) => k.status === 'proposed')) {
    const m = shopOf(b.shopId);
    if (m && b.proposed) todos.push({ key: 'b' + b.id, icon: 'time', tone: 'acc', title: '시간을 바꾸자고 했어요', amount: `${dateLabel(b.proposed.date, true)} ${b.proposed.time}`, sub: `${m.shop.name} · ${b.service}`, thumb: withDefaults(m.shop.profile).coverUri, cta: '답하기', href: { pathname: '/booking/[id]', params: { id: b.id } } });
  }

  // 다시 맡기기: 끝난 일의 가게 (최근 순, 겹치지 않게)
  const again: MarketShop[] = [];
  for (const j of [...done].sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))) {
    const m = shopOf(j.shopId);
    if (m && !again.includes(m)) again.push(m);
  }

  const nothing = !active.length && !upcoming.length && !done.length;
  const cardW = Math.round(Math.max(w - 40, 240) * 0.8);
  const thumb = (m: MarketShop | undefined) => (m ? withDefaults(m.shop.profile).coverUri : undefined);

  return (
    <Screen onRefresh={refresh} tabs>
      <View style={s.top} onLayout={(e) => setW(e.nativeEvent.layout.width + 40)}>
        <View style={s.logo}>
          <Image source={require('../../../../assets/images/mark-white.png')} style={s.logoImg} accessibilityLabel="맡김" />
        </View>
        <Text style={s.hello}>내 맡김</Text>
        <View style={{ flex: 1 }} />
        {chat.threads.length ? (
          <Pressable onPress={() => router.push('/chats')} hitSlop={6} style={s.bell} accessibilityRole="button" accessibilityLabel={chat.unread ? `가게 답 ${chat.unread}개 새로 옴` : '가게에 문의한 것'}>
            <Ionicons name="chatbubble-ellipses-outline" size={22} color={C.ink} />
            {chat.unread ? (
              <View style={s.bellN}>
                <Text style={s.bellNT}>{chat.unread > 9 ? '9+' : chat.unread}</Text>
              </View>
            ) : null}
          </Pressable>
        ) : null}
        <Pressable onPress={() => router.push('/inbox')} hitSlop={6} style={s.bell} accessibilityRole="button" accessibilityLabel={unread ? `알림 ${unread}개 새로 옴` : '알림'}>
          <Ionicons name="notifications-outline" size={22} color={C.ink} />
          {unread ? (
            <View style={s.bellN}>
              <Text style={s.bellNT}>{unread > 9 ? '9+' : unread}</Text>
            </View>
          ) : null}
        </Pressable>
        <Pressable onPress={() => router.push('/points')} hitSlop={6} style={s.pts} accessibilityRole="button" accessibilityLabel={`포인트 ${commas(points)}P`}>
          <View style={s.ptsP}>
            <Text style={s.ptsPT}>P</Text>
          </View>
          <Text style={s.ptsT}>{commas(points)}</Text>
        </Pressable>
      </View>
      {auth.demo ? <DemoBadge text="시연 모드 · 실제 결제·알림은 없어요" /> : null}

      {nothing ? (
        <Empty icon="sparkles-outline" title="아직 맡긴 일이 없어요" sub="가게를 찾아 예약하면 여기서 진행 상황을 한눈에 볼 수 있어요.">
          <Pressable onPress={() => router.navigate('/find')} style={s.cta} accessibilityRole="button">
            <Text style={s.ctaT}>가게 찾기</Text>
          </Pressable>
        </Empty>
      ) : null}

      {active.length ? (
        <View style={{ gap: 10 }}>
          <SecHead title={`맡긴 일 ${active.length}`} more="전체" onMore={() => router.navigate('/jobs')} />
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            snapToInterval={cardW + 12}
            decelerationRate="fast"
            style={s.bleed}
            contentContainerStyle={s.bleedIn}>
            {active.map((j) => {
              const m = shopOf(j.shopId);
              return m ? <JobPhotoCard key={j.id} j={j} m={m} width={active.length === 1 ? w - 40 : cardW} /> : null;
            })}
          </ScrollView>
        </View>
      ) : null}

      {todos.length ? (
        <View style={{ gap: 8 }}>
          <SecHead title={`지금 답해 주세요 ${todos.length}`} />
          <View style={s.box}>
            {todos.map((t, i) => (
              <Pressable key={t.key} onPress={() => router.push(t.href)} style={({ pressed }) => [s.todo, i > 0 && s.line, pressed && { opacity: 0.85 }]} accessibilityRole="button" accessibilityLabel={`${t.title} ${t.amount ?? ''} ${t.sub} ${t.cta}`}>
                <Thumb uri={t.thumb} icon={t.icon} />
                <View style={{ flex: 1, minWidth: 0, gap: 1 }}>
                  <Text style={s.todoS} numberOfLines={1}>
                    {t.sub}
                  </Text>
                  <Text style={s.todoT} numberOfLines={1}>
                    {t.title}
                  </Text>
                  {t.amount ? <Text style={[s.todoA, { color: TONE[t.tone] }]}>{t.amount}</Text> : null}
                </View>
                <View style={[s.todoBtn, { backgroundColor: TONE[t.tone] }]}>
                  <Text style={s.todoBtnT}>{t.cta}</Text>
                </View>
              </Pressable>
            ))}
          </View>
        </View>
      ) : !nothing ? (
        <View style={s.calm}>
          <Ionicons name="checkmark-circle" size={18} color="#2b8a3e" />
          <Text style={s.calmT}>지금 답할 것은 없어요. 진행되면 바로 알려 드려요.</Text>
        </View>
      ) : null}

      {upcoming.length ? (
        <View style={{ gap: 8 }}>
          <SecHead title={`다가오는 예약 ${upcoming.length}`} more="전체" onMore={() => router.navigate('/bookings')} />
          <View style={s.box}>
            {upcoming.slice(0, 3).map((b, i) => {
              const m = shopOf(b.shopId);
              if (!m) return null;
              const lab = MY_BOOKING[b.status];
              return (
                <Pressable key={b.id} onPress={() => router.push({ pathname: '/booking/[id]', params: { id: b.id } })} style={[s.bk, i > 0 && s.line]} accessibilityRole="button" accessibilityLabel={`${m.shop.name} ${dateLabel(b.date)} ${b.time} ${lab.text}`}>
                  <Thumb uri={thumb(m)} icon={IND_ICON[m.shop.industry]} />
                  <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
                    <Text style={s.bkWhen}>
                      {dateLabel(b.date, true)} {b.time}
                    </Text>
                    <Text style={s.bkShop} numberOfLines={1}>
                      {m.shop.name} · {b.service}
                    </Text>
                    <View style={{ flexDirection: 'row', marginTop: 2 }}>
                      <Pill text={lab.text} tone={lab.tone} />
                    </View>
                  </View>
                  <Ionicons name="chevron-forward" size={18} color="#b4b6bc" />
                </Pressable>
              );
            })}
          </View>
        </View>
      ) : null}

      {noReview.length ? (
        <Pressable onPress={() => router.push({ pathname: '/review/[id]', params: { id: noReview[0].id } })} style={s.rv} accessibilityRole="button">
          <Ionicons name="gift-outline" size={20} color={C.accText} />
          <View style={{ flex: 1 }}>
            <Text style={s.rvT}>{reviewPointsFor(noReview[0].payment?.total ?? 0, { shopId: noReview[0].shopId, mine: reviews }) ? `후기 쓰고 ${reviewPointsFor(1)}P 받기` : '후기 남기기'}</Text>
            <Text style={s.rvS} numberOfLines={1}>
              {shopOf(noReview[0].shopId)?.shop.name} · {noReview[0].service}
              {noReview.length > 1 ? ` 외 ${noReview.length - 1}건` : ''}
            </Text>
          </View>
          <Ionicons name="chevron-forward" size={18} color="#b4b6bc" />
        </Pressable>
      ) : null}

      <Pressable onPress={() => router.push('/invite')} style={s.rv} accessibilityRole="button">
        <Ionicons name="people-outline" size={20} color={C.accText} />
        <View style={{ flex: 1 }}>
          <Text style={s.rvT}>친구 초대하면 둘 다 {commas(INVITE_RULES.reward)}P</Text>
          <Text style={s.rvS} numberOfLines={1}>
            친구가 첫 결제를 하면 7일 뒤 함께 받아요
          </Text>
        </View>
        <Ionicons name="chevron-forward" size={18} color="#b4b6bc" />
      </Pressable>

      {again.length ? (
        <View style={{ gap: 10 }}>
          <SecHead title="다시 맡기기" />
          <ScrollView horizontal showsHorizontalScrollIndicator={false} style={s.bleed} contentContainerStyle={s.bleedIn}>
            {again.map((m) => {
              const cover = thumb(m);
              return (
                <Pressable key={m.shop.id} onPress={() => router.push({ pathname: '/shop/[id]', params: { id: m.shop.id } })} style={s.ag} accessibilityRole="button" accessibilityLabel={`${m.shop.name} 다시 맡기기`}>
                  {cover ? <Image source={{ uri: cover }} style={s.agImg} accessibilityIgnoresInvertColors /> : <View style={s.agImg} />}
                  <LinearGradient colors={['rgba(0,0,0,0)', 'rgba(0,0,0,0.65)']} style={s.agShade} />
                  <View style={s.agBody}>
                    <Text style={s.agT} numberOfLines={1}>
                      {m.shop.name}
                    </Text>
                    <Text style={s.agL}>다시 예약 ›</Text>
                  </View>
                </Pressable>
              );
            })}
          </ScrollView>
        </View>
      ) : null}
    </Screen>
  );
}

const TONE = { warn: C.accText, ok: '#2b8a3e', acc: C.accText };

function Thumb({ uri, icon }: { uri?: string; icon: Icon }) {
  return (
    <View style={s.th}>
      {uri ? <Image source={{ uri }} style={s.thImg} accessibilityIgnoresInvertColors /> : <Ionicons name={icon} size={20} color={C.accText} />}
    </View>
  );
}

const s = StyleSheet.create({
  top: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingTop: 4 },
  logo: { width: 32, height: 32, borderRadius: 10, backgroundColor: C.acc, alignItems: 'center', justifyContent: 'center' },
  logoImg: { width: 22, height: 22 },
  hello: { fontSize: 22, fontWeight: '800', color: C.ink, letterSpacing: -0.4 },
  bell: { width: 38, height: 38, borderRadius: 19, alignItems: 'center', justifyContent: 'center' },
  bellN: { position: 'absolute', top: 2, right: 0, minWidth: 18, height: 18, borderRadius: 9, paddingHorizontal: 4, backgroundColor: '#e03131', alignItems: 'center', justifyContent: 'center', borderWidth: 2, borderColor: '#fff' },
  bellNT: { color: '#fff', fontSize: 10, fontWeight: '800' },
  pts: { flexDirection: 'row', alignItems: 'center', gap: 6, backgroundColor: C.soft, borderRadius: 99, paddingLeft: 5, paddingRight: 12, height: 34 },
  ptsP: { width: 24, height: 24, borderRadius: 12, backgroundColor: C.acc, alignItems: 'center', justifyContent: 'center' },
  ptsPT: { color: '#fff', fontSize: 12, fontWeight: '900' },
  ptsT: { fontSize: 14, fontWeight: '800', color: C.ink },
  bleed: { marginHorizontal: -20 },
  bleedIn: { gap: 12, paddingHorizontal: 20 },
  cta: { marginTop: 12, backgroundColor: C.acc, borderRadius: 99, paddingHorizontal: 22, paddingVertical: 11 },
  ctaT: { color: '#fff', fontSize: 15, fontWeight: '800' },
  box: { backgroundColor: '#fff', borderWidth: 1, borderColor: C.line, borderRadius: 18, paddingHorizontal: 12 },
  line: { borderTopWidth: 1, borderTopColor: C.line },
  todo: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 12 },
  todoT: { fontSize: 15, fontWeight: '800', color: C.ink },
  todoS: { fontSize: 12, color: C.mut },
  todoA: { fontSize: 15, fontWeight: '800' },
  todoBtn: { borderRadius: 12, paddingHorizontal: 14, paddingVertical: 9 },
  todoBtnT: { color: '#fff', fontSize: 14, fontWeight: '800' },
  th: { width: 52, height: 52, borderRadius: 12, overflow: 'hidden', backgroundColor: C.accSoft, alignItems: 'center', justifyContent: 'center' },
  thImg: { width: '100%', height: '100%' },
  calm: { flexDirection: 'row', alignItems: 'center', gap: 8, backgroundColor: '#f4fbf5', borderRadius: 12, padding: 12 },
  calmT: { flex: 1, fontSize: 14, color: C.ink },
  bk: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 12 },
  bkWhen: { fontSize: 15, fontWeight: '800', color: C.ink },
  bkShop: { fontSize: 13, color: C.mut },
  rv: { flexDirection: 'row', alignItems: 'center', gap: 10, backgroundColor: C.accSoft, borderRadius: 14, padding: 14 },
  rvT: { fontSize: 15, fontWeight: '800', color: C.ink },
  rvS: { fontSize: 13, color: C.mut, marginTop: 1 },
  ag: { width: 150, height: 112, borderRadius: 14, overflow: 'hidden', backgroundColor: C.soft },
  agImg: { position: 'absolute', width: '100%', height: '100%' },
  agShade: { position: 'absolute', left: 0, right: 0, top: 0, bottom: 0 },
  agBody: { position: 'absolute', left: 10, right: 10, bottom: 9 },
  agT: { fontSize: 14, fontWeight: '800', color: '#fff' },
  agL: { fontSize: 12, fontWeight: '700', color: '#ffd8c2', marginTop: 1 },
});
