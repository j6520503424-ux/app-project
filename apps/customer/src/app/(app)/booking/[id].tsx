import Ionicons from '@expo/vector-icons/Ionicons';
import {
  Btn, Card, colors as C, dateLabel, DemoBadge, formatTel, isActive, Pill, priceText, replyLeft, Row, Screen, useAuth, useMarket, whenText, withDefaults,
} from '@matgim/core';
import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Image, Pressable, StyleSheet, Text, View } from 'react-native';

import { MY_BOOKING, MY_CANCEL_REASONS } from '@/features/booking';
import { callShop, run, toast } from '@/features/notify';
import { Empty } from '@/features/parts';

const left = (min: number) => (min <= 0 ? '곧 자동 취소돼요' : min < 60 ? `${min}분 안에 답이 와요` : `${Math.floor(min / 60)}시간 ${min % 60 ? `${min % 60}분 ` : ''}안에 답이 와요`);

export default function BookingDetail() {
  const p = useLocalSearchParams<{ id: string; fresh?: string }>();
  const { bookings, shopOf, cancelBooking, answerProposal, demo, refresh } = useMarket();
  const { auth } = useAuth();
  const [canceling, setCanceling] = useState(false);
  const b = bookings.find((x) => x.id === p.id);
  const m = shopOf(b?.shopId);
  if (!b || !m) return <Screen onRefresh={refresh} onBack={() => router.back()} title="예약"><Empty icon="calendar-outline" title="예약을 찾지 못했어요" /></Screen>;
  const prof = withDefaults(m.shop.profile);
  const lab = MY_BOOKING[b.status];
  const wait = replyLeft(b, prof.booking);

  return (
    <Screen onRefresh={refresh} onBack={() => (router.canGoBack() ? router.back() : router.replace('/bookings'))} title="예약">
      {p.fresh && (b.status === 'requested' || b.status === 'confirmed') ? (
        <View style={s.sent}>
          <Ionicons name={b.status === 'confirmed' ? 'checkmark-circle' : 'paper-plane'} size={22} color={C.accText} />
          <View style={{ flex: 1 }}>
            <Text style={s.sentT}>{b.status === 'confirmed' ? '예약이 확정됐어요' : '예약 요청을 보냈어요'}</Text>
            <Text style={s.sentS}>{b.status === 'confirmed' ? '전날 저녁과 1시간 전에 알림으로 알려 드려요.' : '사장님이 수락하면 알림으로 알려 드려요.'}</Text>
          </View>
        </View>
      ) : null}

      <Pressable onPress={() => router.push({ pathname: '/shop/[id]', params: { id: m.shop.id } })} style={s.shop} accessibilityRole="button" accessibilityLabel={`${m.shop.name} 가게 보기`}>
        {prof.coverUri ? <Image source={{ uri: prof.coverUri }} style={s.shopImg} accessibilityIgnoresInvertColors /> : <View style={s.shopImg} />}
        <View style={{ flex: 1 }}>
          <Text style={s.shopN}>{m.shop.name}</Text>
          <Text style={s.meta} numberOfLines={1}>
            {m.shop.address}
          </Text>
        </View>
        <Ionicons name="chevron-forward" size={18} color="#b4b6bc" />
      </Pressable>

      <View style={s.status}>
        <Pill text={lab.text} tone={lab.tone} />
        <Text style={s.when}>
          {dateLabel(b.date)} {b.time}
        </Text>
        {b.status === 'requested' && wait !== null ? <Text style={s.sub}>{left(wait)}</Text> : null}
        {b.status === 'confirmed' ? <Text style={s.sub}>시간 맞춰 가게에 가면 사장님이 접수해요. 전날 저녁과 1시간 전에 알려 드려요.</Text> : null}
        {(b.status === 'declined' || b.status === 'cancelled') && b.reason ? (
          <Text style={s.sub}>
            {b.cancelledBy === 'auto' ? '사장님이 답 기한 안에 답하지 못해 자동으로 취소됐어요.' : b.cancelledBy === 'customer' ? `내가 취소 · ${b.reason}` : `사장님: ${b.reason}`}
          </Text>
        ) : null}
      </View>

      {b.status === 'proposed' && b.proposed ? (
        <Card tone="acc">
          <Text style={s.propK}>사장님이 이 시간은 어떠냐고 물어봤어요</Text>
          <Text style={s.propV}>
            {dateLabel(b.proposed.date)} {b.proposed.time}
          </Text>
          {b.reason ? <Text style={s.sub}>“{b.reason}”</Text> : null}
          <View style={{ flexDirection: 'row', gap: 8, marginTop: 6 }}>
            <Btn label="이 시간으로 할게요" onPress={() => run(() => answerProposal(b.id, true))} style={{ flex: 1 }} />
            <Btn label="안 돼요" kind="line" onPress={() => run(() => answerProposal(b.id, false))} style={{ flex: 0.6 }} />
          </View>
          <Text style={s.small}>{b.fromConfirmed ? '안 된다고 하면 원래 시간 그대로 예약이 유지돼요.' : '안 된다고 하면 이 예약은 취소돼요.'}</Text>
        </Card>
      ) : null}

      <View style={s.rows}>
        <Row k="작업" v={b.service} />
        <Row k="금액" v={b.price ? priceText(b) : '무료'} />
        <Row k="시간" v={whenText(b)} />
        <Row k="맡길 것" v={b.item} />
        {b.request ? <Row k="요청사항" v={b.request} /> : null}
        <Row k="가게 전화" v={formatTel(m.shop.phone)} tone="mut" />
      </View>
      {m.shop.phone ? <Btn label={`가게에 전화 · ${formatTel(m.shop.phone)}`} kind="line" onPress={() => callShop(m.shop.phone, formatTel(m.shop.phone))} /> : null}

      {b.status === 'done' && b.jobId ? <Btn label="맡긴 일 진행 보기" onPress={() => router.push({ pathname: '/job/[id]', params: { id: b.jobId! } })} /> : null}
      {!isActive(b) ? (
        <Btn label="같은 작업으로 다시 예약" kind={b.status === 'done' ? 'line' : 'primary'} onPress={() => router.push({ pathname: '/book/[id]', params: { id: m.shop.id, menu: b.menuId, item: b.item } })} />
      ) : null}

      {isActive(b) && b.status !== 'proposed' ? (
        canceling ? (
          <Card tone="soft">
            <Text style={s.propK}>왜 취소하세요?</Text>
            {MY_CANCEL_REASONS.map((r) => (
              <Pressable
                key={r}
                onPress={() =>
                  run(async () => {
                    await cancelBooking(b.id, r);
                    setCanceling(false);
                  })
                }
                style={s.reason}
                accessibilityRole="button">
                <Text style={s.reasonT}>{r}</Text>
              </Pressable>
            ))}
            <Btn label="취소 안 할래요" kind="ghost" onPress={() => setCanceling(false)} />
          </Card>
        ) : (
          <View style={{ flexDirection: 'row', gap: 8 }}>
            <Btn label="시간 바꾸기" kind="line" onPress={() => router.push({ pathname: '/book/[id]', params: { id: m.shop.id, change: b.id } })} style={{ flex: 1 }} />
            <Btn label="예약 취소" kind="line" onPress={() => setCanceling(true)} style={{ flex: 1 }} />
          </View>
        )
      ) : null}

      {auth.demo && (b.status === 'requested' || b.status === 'confirmed') ? (
        <View style={s.demo}>
          <DemoBadge text="시연 · 사장님 쪽에서 일어나는 일" />
          {b.status === 'requested' ? (
            <Btn label="사장님이 수락" kind="line" onPress={() => run(() => demo.accept(b.id))} />
          ) : (
            <Btn
              label="가게에 도착 · 사장님이 접수"
              kind="line"
              onPress={() =>
                run(async () => {
                  const j = await demo.arrive(b.id);
                  toast('접수됐어요', '이제 맡긴 일 화면에서 진행 상황을 볼 수 있어요.');
                  router.replace({ pathname: '/job/[id]', params: { id: j.id } });
                })
              }
            />
          )}
        </View>
      ) : null}
    </Screen>
  );
}

const s = StyleSheet.create({
  sent: { flexDirection: 'row', alignItems: 'center', gap: 12, backgroundColor: C.accSoft, borderRadius: 16, padding: 14 },
  sentT: { fontSize: 16, fontWeight: '800', color: C.ink },
  sentS: { fontSize: 13, color: C.mut },
  shop: { flexDirection: 'row', alignItems: 'center', gap: 12, borderWidth: 1, borderColor: C.line, borderRadius: 16, padding: 10 },
  shopImg: { width: 52, height: 52, borderRadius: 12, backgroundColor: C.soft },
  shopN: { fontSize: 16, fontWeight: '800', color: C.ink },
  meta: { fontSize: 12, color: C.mut },
  status: { gap: 6, alignItems: 'flex-start' },
  when: { fontSize: 24, fontWeight: '800', color: C.ink, letterSpacing: -0.5 },
  sub: { fontSize: 13, color: C.mut, lineHeight: 19 },
  propK: { fontSize: 14, fontWeight: '700', color: C.ink },
  propV: { fontSize: 22, fontWeight: '800', color: C.accText },
  small: { fontSize: 12, color: C.mut, marginTop: 4 },
  rows: { borderTopWidth: 1, borderTopColor: C.line, paddingTop: 8, gap: 2 },
  reason: { paddingVertical: 12, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: C.line },
  reasonT: { fontSize: 15, color: C.ink },
  demo: { gap: 8, marginTop: 10, paddingTop: 14, borderTopWidth: 1, borderTopColor: C.line, borderStyle: 'dashed' },
});
