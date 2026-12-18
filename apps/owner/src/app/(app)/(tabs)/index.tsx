import Ionicons from '@expo/vector-icons/Ionicons';
import {
  Btn, byTime, Card, chatUnread, colors as C, DemoBadge, openRefund, pendingExtra, Pill, quoteView, replyLeft, Screen, toMin, useAuth, useBiz, useChat, useWide, won, ymd,
} from '@matgim/core';
import { router } from 'expo-router';
import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { Dashboard } from '@/features/desk/dashboard';
import { JobCard } from '@/features/job-card';
import { ownerInbox, useSeenAt } from '@/features/inbox';
import { run } from '@/features/notify';

const isToday = (iso?: string) => !!iso && new Date(iso).toDateString() === new Date().toDateString();

/** PC(넓은 화면)에선 대시보드, 폰에선 오늘 화면. */
export default function Home() {
  return useWide() ? <Dashboard /> : <Today />;
}

function Today() {
  const { shop, jobs, tier, bookings, profile, reviews, checkIn, quotes, refresh } = useBiz();
  const { auth } = useAuth();
  const chat = useChat();
  const [tab, setTab] = useState<'open' | 'done'>('open');
  const seenAt = useSeenAt(shop?.id);
  if (!shop) return null;
  const fresh = ownerInbox(jobs, bookings, reviews).filter((n) => n.at > seenAt).length;
  const open = jobs.filter((j) => j.stage < 4);
  const done = jobs.filter((j) => j.stage === 4);
  const waiting = open.filter((j) => pendingExtra(j)).length;
  const paidToday = done.filter((j) => isToday(j.payment?.paidAt)).reduce((a, j) => a + (j.payment?.total ?? 0), 0);
  const list = tab === 'open' ? open : done;
  const now = new Date();
  const today = ymd(now);
  const nowM = now.getHours() * 60 + now.getMinutes();
  const todays = bookings.filter((b) => b.date === today && b.status === 'confirmed').sort(byTime);
  const next = todays[0];
  const lateMin = next ? nowM - toMin(next.time) : 0;
  const asks = bookings.filter((b) => b.status === 'requested');
  const refundAsks = jobs.filter((j) => openRefund(j)?.status === 'requested');
  const quoteAsks = quotes.filter((q) => quoteView(q) === 'requested');
  const soonest = Math.min(...asks.map((b) => replyLeft(b, profile.booking) ?? 1e9));
  const dateText = now.toLocaleDateString('ko-KR', { month: 'long', day: 'numeric', weekday: 'short' });

  return (
    <Screen onRefresh={refresh} tabs footer={<Btn label="예약 없이 온 손님 접수" kind="line" onPress={() => router.push('/walkin')} />}>
      <View style={s.brand}>
        <Ionicons name="car-sport" size={18} color={C.acc} />
        <Text style={s.brandT}>맡김 사장님</Text>
        <View style={{ flex: 1 }} />
        <Pill text={`${tier.name} ${Math.round(tier.rate * 1000) / 10}%`} tone="dark" />
        <Pressable onPress={() => router.push('/chats')} hitSlop={6} style={s.bell} accessibilityRole="button" accessibilityLabel={chat.unread ? `답할 문의 ${chat.unread}개` : '손님 문의'}>
          <Ionicons name="chatbubbles-outline" size={22} color={C.ink} />
          {chat.unread ? (
            <View style={s.badge}>
              <Text style={s.badgeT}>{chat.unread > 9 ? '9+' : chat.unread}</Text>
            </View>
          ) : null}
        </Pressable>
        <Pressable onPress={() => router.push('/customers')} hitSlop={6} style={s.bell} accessibilityRole="button" accessibilityLabel="손님 장부">
          <Ionicons name="people-outline" size={22} color={C.ink} />
        </Pressable>
        <Pressable onPress={() => router.push('/inbox')} hitSlop={6} style={s.bell} accessibilityRole="button" accessibilityLabel={fresh ? `알림 ${fresh}개 새로 옴` : '알림'}>
          <Ionicons name="notifications-outline" size={22} color={C.ink} />
          {fresh ? (
            <View style={s.badge}>
              <Text style={s.badgeT}>{fresh > 9 ? '9+' : fresh}</Text>
            </View>
          ) : null}
        </Pressable>
      </View>
      <View>
        <Text style={s.shop} accessibilityRole="header" numberOfLines={1}>
          {shop.name}
        </Text>
        <Text style={s.date}>{dateText}</Text>
      </View>
      {auth.demo ? <DemoBadge text="시연 모드 · 손님에게 실제 알림은 안 가요" /> : null}

      <View style={s.stats}>
        <Stat k="작업 중" v={String(open.filter((j) => j.stage < 3).length)} />
        <Stat k="동의 대기" v={String(waiting)} warn={waiting > 0} />
        <Stat k="오늘 결제" v={won(paidToday)} wide />
      </View>

      {asks.length ? (
        <Pressable onPress={() => router.push('/bookings')} style={s.ask} accessibilityRole="button" accessibilityLabel={`답할 예약 요청 ${asks.length}건`}>
          <Ionicons name="chatbubble-ellipses" size={18} color={C.acc} />
          <Text style={s.askT}>
            답할 요청 {asks.length}
            {soonest < 1e9 ? <Text style={s.askS}> · {soonest <= 0 ? '곧 자동 취소' : soonest < 60 ? `${soonest}분 남음` : `${Math.floor(soonest / 60)}시간 남음`}</Text> : null}
          </Text>
          <Ionicons name="chevron-forward" size={18} color={C.mut} />
        </Pressable>
      ) : null}

      {chat.unread ? (
        <Pressable onPress={() => router.push('/chats')} style={s.ask} accessibilityRole="button" accessibilityLabel={`답할 손님 문의 ${chat.unread}건`}>
          <Ionicons name="chatbubbles" size={18} color={C.acc} />
          <Text style={s.askT} numberOfLines={1}>
            답할 문의 {chat.unread}
            <Text style={s.askS}> · {chat.threads.find((t) => chatUnread(t, 'owner'))?.lastText}</Text>
          </Text>
          <Ionicons name="chevron-forward" size={18} color={C.mut} />
        </Pressable>
      ) : null}

      {quoteAsks.length ? (
        <Pressable onPress={() => router.push('/quotes')} style={s.ask} accessibilityRole="button" accessibilityLabel={`답할 견적 요청 ${quoteAsks.length}건`}>
          <Ionicons name="document-text" size={18} color={C.acc} />
          <Text style={s.askT}>
            답할 견적 요청 {quoteAsks.length}
            <Text style={s.askS}> · {quoteAsks[0].title}</Text>
          </Text>
          <Ionicons name="chevron-forward" size={18} color={C.mut} />
        </Pressable>
      ) : null}

      {refundAsks.length ? (
        <Pressable
          onPress={() => router.push({ pathname: '/job/[id]', params: { id: refundAsks[0].id } })}
          style={[s.ask, { backgroundColor: '#fff8e6' }]}
          accessibilityRole="button"
          accessibilityLabel={`답할 환불 요청 ${refundAsks.length}건`}>
          <Ionicons name="return-down-back" size={18} color="#b35c00" />
          <Text style={s.askT}>
            답할 환불 요청 {refundAsks.length}
            <Text style={[s.askS, { color: '#b35c00' }]}> · 3일 안에 답해 주세요</Text>
          </Text>
          <Ionicons name="chevron-forward" size={18} color={C.mut} />
        </Pressable>
      ) : null}

      {next ? (
        <View style={s.next}>
          <View style={{ flex: 1, gap: 2 }}>
            <Text style={s.nextK}>{lateMin > 10 ? `다음 손님 · ${lateMin}분 지났어요` : '다음 손님'}</Text>
            <Text style={s.nextT}>{next.time}</Text>
            <Text style={s.nextI} numberOfLines={1}>
              {next.item.split(' · ')[0]} · {next.service}
            </Text>
          </View>
          <View style={{ gap: 6, alignItems: 'flex-end' }}>
            <Pressable
              style={s.nextBtn}
              accessibilityRole="button"
              accessibilityLabel={`${next.time} ${next.item} 도착 접수`}
              onPress={() =>
                run(async () => {
                  const j = await checkIn(next.id);
                  router.push({ pathname: '/job/[id]', params: { id: j.id } });
                })
              }>
              <Text style={s.nextBtnT}>도착 · 접수</Text>
            </Pressable>
            <Pressable onPress={() => router.push({ pathname: '/booking/[id]', params: { id: next.id } })} hitSlop={6} accessibilityRole="button">
              <Text style={s.nextMore}>예약 보기 ›</Text>
            </Pressable>
          </View>
        </View>
      ) : null}
      {todays.length > 1 ? (
        <Pressable onPress={() => router.push('/bookings')} accessibilityRole="button" hitSlop={4}>
          <Text style={s.after}>
            그다음 {todays[1].time} {todays[1].item.split(' · ')[0]}
            {todays.length > 2 ? ` 외 ${todays.length - 2}건` : ''} ›
          </Text>
        </Pressable>
      ) : null}

      {!profile.menu.length ? (
        <Card tone="soft" onPress={() => router.push('/profile/menu')} label="가격표 넣기">
          <Text style={s.wT}>가격표를 넣어야 예약을 받을 수 있어요</Text>
          <Text style={s.wB}>손님은 가격표에서 작업을 골라 예약해요 ›</Text>
        </Card>
      ) : null}

      {jobs.length === 0 ? (
        <Card tone="acc">
          <Text style={s.wT}>등록 끝! 이제 손님만 오면 돼요</Text>
          <Text style={s.wB}>1. ‘가게 꾸미기’에서 가격표와 영업시간을 넣으면 손님이 앱에서 예약해요.</Text>
          <Text style={s.wB}>2. 가게 QR을 뽑아 계산대에 붙여 두세요. 예약 없이 온 손님도 찍어서 바로 접수해요.</Text>
          <Btn label="가게 QR 보기" kind="line" onPress={() => router.push('/qr')} style={{ marginTop: 6 }} />
        </Card>
      ) : (
        <>
          <View style={s.listHead}>
            <Text style={s.h} accessibilityRole="header">
              {tab === 'open' ? '진행 중인 작업' : '끝난 일'}
            </Text>
            <View style={s.seg} accessibilityRole="tablist">
              {(['open', 'done'] as const).map((v) => (
                <Pressable key={v} onPress={() => setTab(v)} accessibilityRole="tab" accessibilityState={{ selected: tab === v }} style={[s.segB, tab === v && s.segOn]}>
                  <Text style={[s.segT, tab === v && s.segTOn]}>{v === 'open' ? `진행 ${open.length}` : `끝남 ${done.length}`}</Text>
                </Pressable>
              ))}
            </View>
          </View>
          {list.length ? (
            list.map((j) => <JobCard key={j.id} job={j} industry={shop.industry} />)
          ) : (
            <Text style={s.empty}>{tab === 'open' ? '진행 중인 일이 없어요.' : '아직 끝난 일이 없어요.'}</Text>
          )}
          {tab === 'open' ? <Text style={s.foot}>손님 동의 없이 붙은 추가금은 결제에 들어가지 않아요.</Text> : null}
        </>
      )}
    </Screen>
  );
}

function Stat({ k, v, warn, wide }: { k: string; v: string; warn?: boolean; wide?: boolean }) {
  return (
    <View style={[s.stat, wide && { flex: 1.6 }, warn && s.statWarn]}>
      <Text style={s.statK}>{k}</Text>
      <Text style={[s.statV, warn && { color: '#8a5a00' }]} numberOfLines={1}>
        {v}
      </Text>
    </View>
  );
}

const s = StyleSheet.create({
  brand: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  brandT: { fontSize: 14, fontWeight: '700', color: C.ink },
  bell: { width: 36, height: 36, alignItems: 'center', justifyContent: 'center', marginLeft: 2 },
  badge: { position: 'absolute', top: 2, right: 0, minWidth: 17, height: 17, borderRadius: 9, paddingHorizontal: 4, backgroundColor: '#e5484d', alignItems: 'center', justifyContent: 'center' },
  badgeT: { color: '#fff', fontSize: 10, fontWeight: '800' },
  shop: { fontSize: 26, fontWeight: '800', color: C.ink, letterSpacing: -0.5 },
  date: { fontSize: 14, color: C.mut, marginTop: 2 },
  stats: { flexDirection: 'row', gap: 8 },
  stat: { flex: 1, backgroundColor: C.soft, borderRadius: 14, paddingVertical: 12, paddingHorizontal: 12, gap: 4 },
  statWarn: { backgroundColor: '#fff3d6' },
  statK: { fontSize: 12, color: C.mut },
  statV: { fontSize: 19, fontWeight: '800', color: C.ink },
  ask: { flexDirection: 'row', alignItems: 'center', gap: 8, backgroundColor: C.accSoft, borderRadius: 14, paddingHorizontal: 14, paddingVertical: 12 },
  askT: { flex: 1, fontSize: 15, fontWeight: '800', color: C.ink },
  askS: { fontWeight: '600', color: C.accText },
  next: { flexDirection: 'row', alignItems: 'center', gap: 12, borderWidth: 1.5, borderColor: C.acc, backgroundColor: '#fffaf6', borderRadius: 18, padding: 16 },
  nextK: { fontSize: 13, color: C.mut, fontWeight: '600' },
  nextT: { fontSize: 28, fontWeight: '800', color: C.accText, letterSpacing: -0.5 },
  nextI: { fontSize: 15, fontWeight: '700', color: C.ink },
  nextBtn: { backgroundColor: C.acc, borderRadius: 12, paddingHorizontal: 16, paddingVertical: 12 },
  nextBtnT: { color: '#fff', fontSize: 15, fontWeight: '800' },
  nextMore: { fontSize: 13, color: C.mut, fontWeight: '600' },
  after: { fontSize: 13, color: C.mut, marginTop: -4, paddingHorizontal: 4 },
  wT: { fontSize: 16, fontWeight: '800', color: C.ink },
  wB: { fontSize: 14, color: C.ink, lineHeight: 21 },
  listHead: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 6 },
  h: { fontSize: 18, fontWeight: '800', color: C.ink },
  seg: { flexDirection: 'row', backgroundColor: C.soft, borderRadius: 10, padding: 3 },
  segB: { paddingHorizontal: 12, paddingVertical: 6, borderRadius: 8 },
  segOn: { backgroundColor: '#fff' },
  segT: { fontSize: 13, color: C.mut, fontWeight: '600' },
  segTOn: { color: C.ink, fontWeight: '800' },
  empty: { fontSize: 15, color: C.mut, textAlign: 'center', paddingVertical: 20 },
  foot: { fontSize: 12, color: C.mut, textAlign: 'center' },
});
