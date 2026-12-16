import Ionicons from '@expo/vector-icons/Ionicons';
import {
  approvedExtras, Btn, clock, colors as C, customerTimeline, DemoBadge, etaOf, formatTel, headline, industryOf, pendingExtra, REVIEW_POINTS, Screen, totalOf, useAuth, useMarket, withDefaults, won,
} from '@matgim/core';
import { router, useLocalSearchParams } from 'expo-router';
import { Image, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import { notify, run } from '@/features/notify';
import { Empty, StageTrack, Stars } from '@/features/parts';

/** 맡긴 일 진행: 배송 조회처럼 지금 단계 · 끝나는 시간 · 맡길 때 사진 · 추가 작업 · 결제 · 후기 */
export default function JobPage() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { jobs, shopOf, reviews, demo } = useMarket();
  const { auth } = useAuth();
  const j = jobs.find((x) => x.id === id);
  const m = shopOf(j?.shopId);
  if (!j || !m) return <Screen onBack={() => router.back()} title="맡긴 일"><Empty icon="receipt-outline" title="맡긴 일을 찾지 못했어요" /></Screen>;
  const prof = withDefaults(m.shop.profile);
  const st = industryOf(m.shop.industry).stages;
  const h = headline(j, st);
  const x = pendingExtra(j);
  const eta = etaOf(j, prof);
  const before = j.photos.filter((p) => p.kind === 'before');
  const after = j.photos.filter((p) => p.kind === 'after');
  const mine = reviews.find((r) => r.jobId === j.id);
  const decided = j.extras.filter((e) => e.status !== 'pending');
  const lines = customerTimeline(j, st).reverse();

  return (
    <Screen onBack={() => (router.canGoBack() ? router.back() : router.replace('/jobs'))} title="맡긴 일">
      <Pressable onPress={() => router.push({ pathname: '/shop/[id]', params: { id: m.shop.id } })} style={s.shop} accessibilityRole="button" accessibilityLabel={`${m.shop.name} 가게 보기`}>
        {prof.coverUri ? <Image source={{ uri: prof.coverUri }} style={s.shopImg} accessibilityIgnoresInvertColors /> : <View style={s.shopImg} />}
        <View style={{ flex: 1, minWidth: 0 }}>
          <Text style={s.shopN}>{m.shop.name}</Text>
          <Text style={s.meta} numberOfLines={1}>
            {j.item} · {j.service}
          </Text>
        </View>
        <Ionicons name="chevron-forward" size={18} color="#b4b6bc" />
      </Pressable>

      <View style={s.hero}>
        <Text style={[s.h, h.tone === 'warn' && { color: '#b35c00' }, h.tone === 'ok' && { color: '#2b8a3e' }, h.tone === 'mut' && { color: C.ink }]} accessibilityRole="header">
          {h.text}
        </Text>
        <StageTrack stage={j.stage} names={st} big />
        {eta && !x ? (
          <View style={s.eta}>
            <Ionicons name="time-outline" size={18} color={C.accText} />
            <Text style={s.etaT}>{eta} 끝나요</Text>
          </View>
        ) : null}
      </View>

      {x ? (
        <Pressable onPress={() => router.push({ pathname: '/extra/[id]', params: { id: j.id } })} style={s.ask} accessibilityRole="button" accessibilityLabel={`추가 작업 ${x.title} 답하기`}>
          <Text style={s.askK}>사장님이 추가 작업을 물어봤어요</Text>
          <View style={s.askRow}>
            {x.photoUri ? <Image source={{ uri: x.photoUri }} style={s.askImg} accessibilityIgnoresInvertColors /> : null}
            <View style={{ flex: 1, gap: 2, minWidth: 0 }}>
              <Text style={s.askV} numberOfLines={1}>
                {x.title}
              </Text>
              <Text style={s.askAmt}>+{won(x.amount)}</Text>
              <Text style={s.askS}>내가 동의해야만 진행해요</Text>
            </View>
            <View style={s.askBtn}>
              <Text style={s.askBtnT}>답하기</Text>
            </View>
          </View>
        </Pressable>
      ) : null}

      {j.stage === 3 ? (
        <View style={s.pay}>
          <Text style={s.payK}>결제할 금액</Text>
          <Text style={s.payV}>{won(totalOf(j))}</Text>
          <Btn label="결제하기" onPress={() => router.push({ pathname: '/pay/[id]', params: { id: j.id } })} />
          <Text style={s.small}>결제하면 {st[4]}할 수 있어요. 앱에서 결제해야 맡김 보호(사진 기록·후기)가 남아요.</Text>
        </View>
      ) : null}

      {j.stage === 4 ? (
        mine ? (
          <View style={s.myRv}>
            <Text style={s.secT}>내가 쓴 후기</Text>
            <Stars n={mine.rating} />
            <Text style={s.rvT}>{mine.text}</Text>
            {mine.reply ? (
              <View style={s.reply}>
                <Text style={s.replyH}>사장님 답글</Text>
                <Text style={s.rvT}>{mine.reply.text}</Text>
              </View>
            ) : null}
          </View>
        ) : (
          <Pressable onPress={() => router.push({ pathname: '/review/[id]', params: { id: j.id } })} style={s.rvAsk} accessibilityRole="button">
            <Ionicons name="star" size={22} color="#f59f00" />
            <View style={{ flex: 1 }}>
              <Text style={s.rvAskT}>어떠셨어요? 후기 쓰고 {REVIEW_POINTS}P 받기</Text>
              <Text style={s.meta}>다른 손님이 가게를 고를 때 큰 도움이 돼요</Text>
            </View>
            <Ionicons name="chevron-forward" size={18} color="#b4b6bc" />
          </Pressable>
        )
      ) : null}

      {after.length ? (
        <View style={{ gap: 8 }}>
          <Text style={s.secT}>{st[3]} 사진</Text>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
            {after.map((p) => (
              <View key={p.id}>
                <Image source={{ uri: p.uri }} style={s.photo} accessibilityLabel={`${st[3]} 사진`} />
                <Text style={s.photoT}>{clock(p.at)}</Text>
              </View>
            ))}
          </ScrollView>
        </View>
      ) : null}

      <View style={{ gap: 8 }}>
        <Text style={s.secT}>맡길 때 사진</Text>
        {before.length ? (
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
            {before.map((p) => (
              <View key={p.id}>
                <Image source={{ uri: p.uri }} style={s.photo} accessibilityLabel={`${st[1]} 사진`} />
                <Text style={s.photoT}>{clock(p.at)}</Text>
              </View>
            ))}
          </ScrollView>
        ) : (
          <Text style={s.small}>사장님이 {st[1]} 사진을 찍으면 여기에 와요.</Text>
        )}
        {j.note ? (
          <View style={s.note}>
            <Ionicons name="information-circle-outline" size={16} color={C.mut} />
            <Text style={s.noteT}>{j.note} · 사장님이 기록했어요</Text>
          </View>
        ) : null}
      </View>

      <View style={s.money}>
        <View style={s.mRow}>
          <Text style={s.mK}>{j.service}</Text>
          <Text style={s.mV}>{won(j.basePrice)}</Text>
        </View>
        {decided.map((e) => (
          <View key={e.id} style={s.mRow}>
            <Text style={[s.mK, e.status === 'declined' && s.off]}>
              {e.title} {e.status === 'declined' ? '(안 함)' : ''}
            </Text>
            <Text style={[s.mV, e.status === 'declined' && s.off]}>{e.status === 'approved' ? `+${won(e.amount)}` : '0원'}</Text>
          </View>
        ))}
        <View style={[s.mRow, s.mTot]}>
          <Text style={s.mTK}>{j.stage === 4 ? '결제한 금액' : '지금까지 금액'}</Text>
          <Text style={s.mTV}>{won(j.basePrice + approvedExtras(j))}</Text>
        </View>
        {j.payment?.usedPoints ? <Text style={s.small}>포인트 {won(j.payment.usedPoints)} 사용 · {j.payment.method}</Text> : null}
      </View>

      <View style={{ gap: 2 }}>
        <Text style={s.secT}>진행 기록</Text>
        {lines.map((l, i) => (
          <View key={i} style={s.tl}>
            <View style={s.tlRail}>
              <View style={[s.tlDot, i === 0 && s.tlDotOn, l.warn && { backgroundColor: '#f59f00' }]} />
              {i < lines.length - 1 ? <View style={s.tlLine} /> : null}
            </View>
            <Text style={s.tlAt}>{clock(l.at)}</Text>
            <Text style={[s.tlT, i === 0 && { fontWeight: '800', color: C.ink }]}>{l.text}</Text>
          </View>
        ))}
        <Text style={s.small}>기록은 시각과 함께 남아 고칠 수 없어요.</Text>
      </View>

      <Btn label={`가게에 전화하기 · ${formatTel(m.shop.phone)}`} kind="line" onPress={() => notify('가게에 전화', `${formatTel(m.shop.phone)}\n(시연판에서는 전화가 걸리지 않아요)`)} />

      {auth.demo && j.stage < 3 ? (
        <View style={s.demo}>
          <DemoBadge text="시연 · 사장님 쪽에서 일어나는 일" />
          {!x ? <Btn label={j.stage === 0 ? `사장님이 ${st[1]} 사진을 보냄` : j.stage === 1 ? `${st[2]} 시작` : `${st[3]} · 결제 요청`} kind="line" onPress={() => run(() => demo.advance(j.id))} /> : null}
          {!x && j.stage >= 1 ? <Btn label="사장님이 추가 작업을 물어봄" kind="line" onPress={() => run(() => demo.askExtra(j.id))} /> : null}
        </View>
      ) : null}
    </Screen>
  );
}

const s = StyleSheet.create({
  shop: { flexDirection: 'row', alignItems: 'center', gap: 12, backgroundColor: C.soft, borderRadius: 16, padding: 10 },
  shopImg: { width: 52, height: 52, borderRadius: 12, backgroundColor: '#e9e9ee' },
  shopN: { fontSize: 16, fontWeight: '800', color: C.ink },
  meta: { fontSize: 13, color: C.mut },
  hero: { alignItems: 'center', gap: 16, paddingVertical: 8 },
  h: { fontSize: 26, fontWeight: '800', color: C.accText, letterSpacing: -0.6, textAlign: 'center' },
  eta: { flexDirection: 'row', alignItems: 'center', gap: 6, backgroundColor: C.accSoft, borderRadius: 12, paddingHorizontal: 16, paddingVertical: 10, alignSelf: 'stretch', justifyContent: 'center' },
  etaT: { fontSize: 18, fontWeight: '800', color: C.accText },
  ask: { gap: 8, backgroundColor: '#fff4e0', borderRadius: 16, padding: 14, borderWidth: 1, borderColor: '#ffd8a8' },
  askRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  askAmt: { fontSize: 16, color: C.accText, fontWeight: '800' },
  askImg: { width: 60, height: 60, borderRadius: 10 },
  askK: { fontSize: 13, color: '#b35c00', fontWeight: '800' },
  askV: { fontSize: 16, color: C.ink, fontWeight: '800' },
  askS: { fontSize: 12, color: C.mut },
  askBtn: { backgroundColor: C.acc, borderRadius: 10, paddingHorizontal: 12, paddingVertical: 8 },
  askBtnT: { color: '#fff', fontWeight: '800', fontSize: 14 },
  pay: { backgroundColor: '#ebfbee', borderRadius: 16, padding: 16, gap: 8 },
  payK: { fontSize: 13, color: '#2b8a3e', fontWeight: '700' },
  payV: { fontSize: 28, fontWeight: '800', color: C.ink },
  small: { fontSize: 12, color: C.mut, lineHeight: 18 },
  myRv: { backgroundColor: C.soft, borderRadius: 16, padding: 14, gap: 6 },
  rvT: { fontSize: 14, color: C.ink, lineHeight: 20 },
  reply: { backgroundColor: '#fff', borderRadius: 10, padding: 10, gap: 2 },
  replyH: { fontSize: 12, fontWeight: '700', color: C.mut },
  rvAsk: { flexDirection: 'row', alignItems: 'center', gap: 12, borderWidth: 1.5, borderColor: '#ffe08a', backgroundColor: '#fffbe6', borderRadius: 16, padding: 14 },
  rvAskT: { fontSize: 15, fontWeight: '800', color: C.ink },
  secT: { fontSize: 16, fontWeight: '800', color: C.ink },
  photo: { width: 150, height: 110, borderRadius: 12, backgroundColor: C.soft },
  photoT: { fontSize: 11, color: C.mut, marginTop: 3 },
  note: { flexDirection: 'row', gap: 6, alignItems: 'center', backgroundColor: C.soft, borderRadius: 10, padding: 10 },
  noteT: { flex: 1, fontSize: 13, color: C.mut },
  money: { borderWidth: 1, borderColor: C.line, borderRadius: 16, padding: 14, gap: 6 },
  mRow: { flexDirection: 'row', justifyContent: 'space-between', gap: 10 },
  mK: { flex: 1, fontSize: 14, color: C.mut },
  mV: { fontSize: 14, color: C.ink, fontWeight: '600' },
  off: { color: '#b4b6bc' },
  mTot: { borderTopWidth: 1, borderTopColor: C.line, paddingTop: 8, marginTop: 2 },
  mTK: { fontSize: 15, fontWeight: '800', color: C.ink },
  mTV: { fontSize: 18, fontWeight: '800', color: C.accText },
  tl: { flexDirection: 'row', gap: 10, minHeight: 34 },
  tlRail: { width: 12, alignItems: 'center' },
  tlDot: { width: 10, height: 10, borderRadius: 5, backgroundColor: '#c9cbd1', marginTop: 4 },
  tlDotOn: { backgroundColor: C.acc },
  tlLine: { flex: 1, width: 2, backgroundColor: C.line, marginTop: 2 },
  tlAt: { width: 72, fontSize: 12, color: C.mut, marginTop: 1 },
  tlT: { flex: 1, fontSize: 14, color: C.mut, lineHeight: 19, paddingBottom: 10 },
  demo: { gap: 8, marginTop: 6, paddingTop: 14, borderTopWidth: 1, borderTopColor: C.line, borderStyle: 'dashed' },
});
