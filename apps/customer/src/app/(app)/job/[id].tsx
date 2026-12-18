import Ionicons from '@expo/vector-icons/Ionicons';
import {
  approvedExtras, Btn, canDropWalkIn, clock, colors as C, commas, dateLabel, DemoBadge, formatTel, headline, industryOf, openRefund, paidOf, pendingExtra, readyInfo, refundBlock, reviewPointsFor, Screen, useAuth, useMarket, withDefaults, won, ymd,
} from '@matgim/core';
import { router, useLocalSearchParams } from 'expo-router';
import { Image, Pressable, StyleSheet, Text, View } from 'react-native';

import { callShop, confirmAsk, run } from '@/features/notify';
import { ExtraAsk, feedOf, PayBtn, Photos, ShopAvatar } from '@/features/feed';
import { Empty, StageTrack, Stars } from '@/features/parts';
import { RefundCards } from '@/features/refund';

/** 맡긴 일: 가게와 주고받은 대화처럼. 위에 지금 단계 · 끝나는 시간, 아래로 사진과 소식, 추가 작업 답 · 결제는 대화 안에서 */
export default function JobPage() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { jobs, shopOf, reviews, demo, answerExtra, dropWalkIn, refresh } = useMarket();
  const { auth } = useAuth();
  const j = jobs.find((x) => x.id === id);
  const m = shopOf(j?.shopId);
  if (!j || !m) return <Screen onRefresh={refresh} onBack={() => router.back()} title="맡긴 일"><Empty icon="receipt-outline" title="맡긴 일을 찾지 못했어요" /></Screen>;
  const prof = withDefaults(m.shop.profile);
  const st = industryOf(m.shop.industry).stages;
  const h = headline(j, st);
  const x = pendingExtra(j);
  const rd = x ? null : readyInfo(j, prof);
  const mine = reviews.find((r) => r.jobId === j.id);
  const decided = j.extras.filter((e) => e.status !== 'pending');
  const feed = feedOf(j, m);
  const thumb = j.photos.find((p) => p.kind === 'before')?.uri ?? prof.coverUri;
  const days = feed.map((f) => dateLabel(ymd(new Date(f.at))));
  const canRefund = !refundBlock(j);
  const open = openRefund(j);
  const refunded = j.payment?.refunded ?? 0;

  return (
    <Screen onRefresh={refresh}
      onBack={() => (router.canGoBack() ? router.back() : router.replace('/jobs'))}
      title={m.shop.name}
      footer={
        <View style={{ flexDirection: 'row', gap: 8 }}>
          <Btn label="가게에 전화" onPress={() => callShop(m.shop.phone, formatTel(m.shop.phone))} style={{ flex: 1 }} />
          <Btn label="가게 보기" kind="line" onPress={() => router.push({ pathname: '/shop/[id]', params: { id: m.shop.id } })} style={{ flex: 1 }} />
        </View>
      }>
      <View style={s.sum}>
        <View style={s.sumTop}>
          {thumb ? <Image source={{ uri: thumb }} style={s.sumImg} accessibilityIgnoresInvertColors /> : <View style={s.sumImg} />}
          <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
            <Text style={[s.h, h.tone === 'warn' && { color: '#b35c00' }, h.tone === 'ok' && { color: '#2b8a3e' }, h.tone === 'mut' && { color: C.ink }]} accessibilityRole="header" numberOfLines={1}>
              <Text style={s.step}>{Math.min(j.stage + 1, 5)}/5 </Text>
              {h.text}
            </Text>
            <Text style={s.meta} numberOfLines={1}>
              {j.item} · {j.service}
            </Text>
          </View>
        </View>
        <StageTrack stage={j.stage} names={st} />
        {rd ? (
          <View style={s.rd} accessibilityLabel={`완료 예정 ${rd.text}, ${rd.left}`}>
            <View style={s.rdTop}>
              <Ionicons name={rd.late ? 'hourglass-outline' : 'time-outline'} size={16} color={rd.late ? '#b35c00' : C.accText} />
              <Text style={s.rdK}>{rd.from === 'shop' ? '완료 예정' : '보통 이때쯤 끝나요'}</Text>
              <Text style={[s.rdV, rd.late && { color: '#b35c00' }]}>{rd.from === 'shop' ? rd.text : `${rd.text}쯤`}</Text>
            </View>
            <View style={s.bar}>
              <View style={[s.barIn, { width: `${Math.round(Math.max(rd.progress, 0.04) * 100)}%` }, rd.late && { backgroundColor: '#f08c00' }]} />
            </View>
            <Text style={s.rdSub}>
              {rd.late ? (rd.from === 'shop' ? '예정 시간이 지났어요. 궁금하면 가게에 전화해 보세요.' : '가격표 시간보다 길어지고 있어요. 곧 소식이 올 거예요.') : `${rd.left}${rd.from === 'shop' ? ' · 가게가 알려 준 시간' : ' · 가격표 기준 어림'}`}
            </Text>
          </View>
        ) : null}
      </View>

      <View style={{ gap: 12 }}>
        {feed.map((f, i) => {
          const d = days[i];
          const div = i === 0 || d !== days[i - 1];
          return (
            <View key={i} style={{ gap: 12 }}>
              {div ? (
                <View style={s.dayDiv}>
                  <Text style={s.dayT}>{d}</Text>
                </View>
              ) : null}
              {f.kind === 'me' ? (
                <View style={s.meRow}>
                  <Text style={s.at}>{clock(f.at)}</Text>
                  <View style={s.me}>
                    <Text style={s.meT}>{f.text}</Text>
                  </View>
                </View>
              ) : f.kind === 'sys' ? (
                <Text style={s.sys}>
                  {clock(f.at)} · {f.text}
                </Text>
              ) : (
                <View style={s.shopRow}>
                  <ShopAvatar m={m} size={32} />
                  <View style={{ flex: 1, minWidth: 0, gap: 4 }}>
                    <Text style={s.who}>
                      {m.shop.name} <Text style={s.at}>{clock(f.at)}</Text>
                    </Text>
                    <View style={[s.bub, f.kind === 'extra' && f.x.status === 'pending' && s.bubHot]}>
                      {f.kind === 'extra' ? (
                        <ExtraAsk j={j} x={f.x} onNo={() => run(() => answerExtra(j.id, f.x.id, false))} />
                      ) : (
                        <>
                          <Text style={s.bubT}>{f.text}</Text>
                          <Photos uris={f.photos ?? []} max={4} />
                          {f.kind === 'done' ? <PayBtn j={j} amount={f.amount} /> : null}
                        </>
                      )}
                    </View>
                  </View>
                </View>
              )}
            </View>
          );
        })}
        <Text style={s.small}>가게가 보낸 기록은 시각과 함께 남아 고칠 수 없어요.</Text>
      </View>

      {canDropWalkIn(j) ? (
        <View style={s.wk}>
          <Text style={s.wkT}>가게 QR로 접수했어요. 사장님이 맡으면서 사진을 찍으면 진행 상황이 여기로 와요.</Text>
          <Btn
            label="접수 취소"
            kind="ghost"
            onPress={() =>
              run(async () => {
                if (!(await confirmAsk('접수를 취소할까요?', '사장님 맡은 일 목록에서도 지워져요.', '취소하기'))) return;
                await dropWalkIn(j.id);
                router.replace('/jobs');
              })
            }
          />
        </View>
      ) : null}

      <RefundCards j={j} />

      {j.offlineAt ? (
        <View style={s.myRv}>
          <Text style={s.secT}>가게에서 결제했어요</Text>
          <Text style={s.meta}>맡김 밖(현금·가게 카드 단말기 등)에서 낸 것으로 가게가 닫았어요. 맡김 결제가 아니라 영수증·환불 요청·후기·포인트는 없어요. 결제 내용은 가게에 물어봐 주세요.</Text>
        </View>
      ) : null}

      {j.stage === 4 && j.payment ? (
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
              <Text style={s.rvAskT}>{reviewPointsFor(j.payment?.total ?? 0, { shopId: j.shopId, mine: reviews }) ? `어떠셨어요? 후기 쓰고 ${reviewPointsFor(j.payment?.total ?? 0)}P 받기` : '어떠셨어요? 후기를 남겨 주세요'}</Text>
              <Text style={s.meta}>다른 손님이 가게를 고를 때 큰 도움이 돼요</Text>
            </View>
            <Ionicons name="chevron-forward" size={18} color="#b4b6bc" />
          </Pressable>
        )
      ) : null}

      {j.payment ? (
        <View style={{ flexDirection: 'row', gap: 8 }}>
          <Btn label="영수증 보기" kind="line" onPress={() => router.push({ pathname: '/receipt/[id]', params: { id: j.id } })} style={{ flex: 1 }} />
          <Btn
            label="다시 맡기기"
            kind="line"
            onPress={() => {
              const menu = prof.menu.find((k) => k.name === j.service);
              router.push({ pathname: '/book/[id]', params: { id: m.shop.id, item: j.item, ...(menu ? { menu: menu.id } : {}) } });
            }}
            style={{ flex: 1 }}
          />
        </View>
      ) : null}
      {canRefund ? (
        <Pressable onPress={() => router.push({ pathname: '/refund/[id]', params: { id: j.id } })} style={s.refundAsk} accessibilityRole="button">
          <Text style={s.refundAskT}>작업이 약속과 달랐나요? 환불 요청</Text>
          <Ionicons name="chevron-forward" size={14} color={C.mut} />
        </Pressable>
      ) : null}

      <View style={s.money}>
        <View style={s.mRow}>
          <Text style={s.mK}>{j.service}</Text>
          <Text style={s.mV}>{won(j.basePrice)}</Text>
        </View>
        {decided.map((e) => (
          <View key={e.id} style={s.mRow}>
            <Text style={[s.mK, e.status !== 'approved' && s.off]}>
              {e.title} {e.status === 'declined' ? '(안 함)' : e.status === 'withdrawn' ? '(가게가 거둔 요청)' : ''}
            </Text>
            <Text style={[s.mV, e.status !== 'approved' && s.off]}>{e.status === 'approved' ? `+${won(e.amount)}` : '0원'}</Text>
          </View>
        ))}
        {j.payment?.usedPoints ? (
          <>
            <View style={[s.mRow, s.mTot]}>
              <Text style={s.mK}>합계</Text>
              <Text style={s.mV}>{won(j.payment.total)}</Text>
            </View>
            <View style={s.mRow}>
              <Text style={s.mK}>포인트 사용</Text>
              <Text style={[s.mV, { color: C.accText }]}>-{won(j.payment.usedPoints)}</Text>
            </View>
          </>
        ) : null}
        <View style={[s.mRow, s.mTot]}>
          <Text style={s.mTK}>{j.offlineAt ? '가게에서 결제' : j.stage === 4 ? '결제한 금액' : '지금까지 금액'}</Text>
          <Text style={s.mTV}>{won(j.payment ? paidOf(j.payment) : j.basePrice + approvedExtras(j))}</Text>
        </View>
        {j.payment && refunded ? (
          <>
            <View style={s.mRow}>
              <Text style={s.mK}>환불</Text>
              <Text style={[s.mV, { color: '#2b8a3e' }]}>-{won(refunded)}</Text>
            </View>
            <Text style={s.small}>
              결제 취소 {won(j.payment.cashRefunded ?? 0)}
              {refunded > (j.payment.cashRefunded ?? 0) ? ` · 포인트 ${commas(refunded - (j.payment.cashRefunded ?? 0))}P 돌려받음` : ''}
            </Text>
          </>
        ) : null}
        {j.payment?.method ? <Text style={s.small}>{j.payment.method}로 결제했어요</Text> : null}
      </View>

      {auth.demo && open && (open.status === 'requested' || open.status === 'review') ? (
        <View style={s.demo}>
          <DemoBadge text="시연 · 가게가 환불 요청에 답함" />
          <Btn label={`가게가 ${won(open.asked)} 환불함`} kind="line" onPress={() => run(() => demo.refundAnswer(j.id, 'refund'))} />
          <Btn label="가게가 다시 작업을 제안함" kind="line" onPress={() => run(() => demo.refundAnswer(j.id, 'redo'))} />
          <Btn label="가게가 거절함" kind="line" onPress={() => run(() => demo.refundAnswer(j.id, 'decline'))} />
        </View>
      ) : null}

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
  rd: { marginTop: 12, backgroundColor: '#fff', borderRadius: 14, padding: 12, gap: 8, borderWidth: 1, borderColor: C.line },
  rdTop: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  rdK: { fontSize: 13, color: C.mut, fontWeight: '600' },
  rdV: { marginLeft: 'auto', fontSize: 15, fontWeight: '800', color: C.ink },
  bar: { height: 6, borderRadius: 3, backgroundColor: '#eef0f3', overflow: 'hidden' },
  barIn: { height: 6, borderRadius: 3, backgroundColor: C.acc },
  rdSub: { fontSize: 12.5, color: C.mut },
  wk: { backgroundColor: C.soft, borderRadius: 14, padding: 14, gap: 4 },
  wkT: { fontSize: 13, color: C.mut, lineHeight: 19 },
  sum: { backgroundColor: '#fff', borderWidth: 1, borderColor: C.line, borderRadius: 18, padding: 12, gap: 12 },
  sumTop: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  sumImg: { width: 52, height: 52, borderRadius: 12, backgroundColor: C.soft },
  step: { color: C.accText },
  dayDiv: { alignSelf: 'center', backgroundColor: C.soft, borderRadius: 99, paddingHorizontal: 12, paddingVertical: 4, marginTop: 4 },
  dayT: { fontSize: 12, color: C.mut, fontWeight: '600' },
  shopRow: { flexDirection: 'row', gap: 8, paddingRight: 24 },
  who: { fontSize: 13, fontWeight: '700', color: C.ink },
  at: { fontSize: 11, color: C.mut, fontWeight: '400' },
  bub: { backgroundColor: C.soft, borderRadius: 16, borderTopLeftRadius: 4, padding: 12, gap: 8 },
  bubHot: { backgroundColor: '#fff', borderWidth: 1.5, borderColor: '#ffc9a8' },
  bubT: { fontSize: 15, color: C.ink, lineHeight: 21 },
  meRow: { flexDirection: 'row', justifyContent: 'flex-end', alignItems: 'flex-end', gap: 6, paddingLeft: 48 },
  me: { backgroundColor: C.acc, borderRadius: 16, borderTopRightRadius: 4, paddingHorizontal: 12, paddingVertical: 9, flexShrink: 1 },
  meT: { fontSize: 14, color: '#fff', fontWeight: '600' },
  sys: { alignSelf: 'center', fontSize: 12, color: C.mut },
  meta: { fontSize: 13, color: C.mut },
  h: { fontSize: 17, fontWeight: '800', color: C.accText, letterSpacing: -0.3 },
  small: { fontSize: 12, color: C.mut, lineHeight: 18 },
  myRv: { backgroundColor: C.soft, borderRadius: 16, padding: 14, gap: 6 },
  rvT: { fontSize: 14, color: C.ink, lineHeight: 20 },
  reply: { backgroundColor: '#fff', borderRadius: 10, padding: 10, gap: 2 },
  replyH: { fontSize: 12, fontWeight: '700', color: C.mut },
  rvAsk: { flexDirection: 'row', alignItems: 'center', gap: 12, borderWidth: 1.5, borderColor: '#ffe08a', backgroundColor: '#fffbe6', borderRadius: 16, padding: 14 },
  rvAskT: { fontSize: 15, fontWeight: '800', color: C.ink },
  secT: { fontSize: 16, fontWeight: '800', color: C.ink },
  money: { borderWidth: 1, borderColor: C.line, borderRadius: 16, padding: 14, gap: 6 },
  mRow: { flexDirection: 'row', justifyContent: 'space-between', gap: 10 },
  mK: { flex: 1, fontSize: 14, color: C.mut },
  mV: { fontSize: 14, color: C.ink, fontWeight: '600' },
  off: { color: '#b4b6bc' },
  mTot: { borderTopWidth: 1, borderTopColor: C.line, paddingTop: 8, marginTop: 2 },
  mTK: { fontSize: 15, fontWeight: '800', color: C.ink },
  mTV: { fontSize: 18, fontWeight: '800', color: C.accText },
  refundAsk: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 2, paddingVertical: 6 },
  refundAskT: { fontSize: 13, color: C.mut, textDecorationLine: 'underline' },
  demo: { gap: 8, marginTop: 6, paddingTop: 14, borderTopWidth: 1, borderTopColor: C.line, borderStyle: 'dashed' },
});
