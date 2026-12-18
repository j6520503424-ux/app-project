import Ionicons from '@expo/vector-icons/Ionicons';
import { clock, colors as C, industryOf, paidOf, pendingExtra, Screen, totalOf, useMarket, withDefaults, won } from '@matgim/core';
import { router } from 'expo-router';
import { useState } from 'react';
import { Image, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import { ExtraAsk, latestOf, PayBtn, Photos, ShopAvatar } from '@/features/feed';
import { run } from '@/features/notify';
import { Empty, Segment } from '@/features/parts';

const day = (iso?: string) => {
  if (!iso) return '';
  const d = new Date(iso);
  return `${d.getMonth() + 1}.${d.getDate()}`;
};

/** 맡긴 일: 진행 중은 가게가 보낸 최근 소식 피드(답할 것 먼저, 위 동그라미로 한 건만 보기) / 끝난 일(후기 안 쓴 것 표시) */
export default function Jobs() {
  const { jobs, shopOf, reviews, answerExtra, refresh } = useMarket();
  const [tab, setTab] = useState<'on' | 'done'>('on');
  const [pick, setPick] = useState<string>();
  const on = jobs
    .filter((j) => j.stage < 4)
    .sort((a, b) => Number(!!pendingExtra(b) || b.stage === 3) - Number(!!pendingExtra(a) || a.stage === 3) || b.updatedAt.localeCompare(a.updatedAt));
  const done = jobs.filter((j) => j.stage >= 4).sort((a, b) => (b.payment?.paidAt ?? b.updatedAt).localeCompare(a.payment?.paidAt ?? a.updatedAt));
  const noReview = done.filter((j) => j.payment && !reviews.some((r) => r.jobId === j.id)).length;

  return (
    <Screen onRefresh={refresh} tabs>
      <Text style={s.h} accessibilityRole="header">
        맡긴 일
      </Text>
      <Segment
        items={[
          { value: 'on', label: `진행 중 ${on.length}` },
          { value: 'done', label: `끝난 일 ${done.length}` },
        ]}
        value={tab}
        onChange={setTab}
      />
      {tab === 'on' ? (
        on.length ? (
          <>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} style={s.bleed} contentContainerStyle={s.avs}>
              {on.map((j) => {
                const m = shopOf(j.shopId);
                if (!m) return null;
                const hot = !!pendingExtra(j) || j.stage === 3;
                const sel = pick === j.id;
                const uri = j.photos.find((p) => p.kind === 'before')?.uri ?? withDefaults(m.shop.profile).coverUri;
                return (
                  <Pressable key={j.id} onPress={() => setPick(sel ? undefined : j.id)} style={s.avBtn} accessibilityRole="button" accessibilityState={{ selected: sel }} accessibilityLabel={`${j.item} 소식만 보기`}>
                    <View style={[s.ring, hot && s.ringHot, sel && s.ringSel]}>
                      <View style={s.avImg}>{uri ? <Image source={{ uri }} style={s.fill} accessibilityIgnoresInvertColors /> : null}</View>
                    </View>
                    {hot ? <View style={s.avDot} /> : null}
                    <Text style={[s.avT, sel && { color: C.accText, fontWeight: '800' }]} numberOfLines={1}>
                      {j.item.split(/[ ·(]/)[0]}
                    </Text>
                  </Pressable>
                );
              })}
            </ScrollView>
            <View style={{ gap: 12 }}>
              {on
                .filter((j) => !pick || j.id === pick)
                .map((j) => {
                  const m = shopOf(j.shopId);
                  const msg = m ? latestOf(j, m) : undefined;
                  if (!m || !msg) return null;
                  const st = industryOf(m.shop.industry).stages;
                  return (
                    <View key={j.id} style={[s.card, (!!pendingExtra(j) || j.stage === 3) && s.cardHot]}>
                      <Pressable onPress={() => router.push({ pathname: '/job/[id]', params: { id: j.id } })} style={s.cardHead} accessibilityRole="button" accessibilityLabel={`${m.shop.name} ${j.item} 대화 보기`}>
                        <ShopAvatar m={m} />
                        <View style={{ flex: 1, minWidth: 0 }}>
                          <Text style={s.shop} numberOfLines={1}>
                            {m.shop.name}
                          </Text>
                          <Text style={s.meta} numberOfLines={1}>
                            {clock(msg.at)} · {j.item} · {st[Math.min(j.stage, 4)]}
                          </Text>
                        </View>
                        <Ionicons name="chevron-forward" size={18} color="#b4b6bc" />
                      </Pressable>
                      {msg.kind === 'extra' ? (
                        <ExtraAsk j={j} x={msg.x} onNo={() => run(() => answerExtra(j.id, msg.x.id, false))} />
                      ) : msg.kind === 'done' ? (
                        <View style={{ gap: 8 }}>
                          <Text style={s.text}>{msg.text}</Text>
                          <Photos uris={msg.photos ?? []} wide />
                          <PayBtn j={j} amount={msg.amount} />
                        </View>
                      ) : msg.kind === 'shop' ? (
                        <View style={{ gap: 8 }}>
                          <Text style={s.text}>{msg.text}</Text>
                          <Photos uris={msg.photos ?? []} wide />
                        </View>
                      ) : (
                        <Text style={s.text}>{msg.text}</Text>
                      )}
                    </View>
                  );
                })}
            </View>
          </>
        ) : (
          <Empty icon="chatbubbles-outline" title="진행 중인 일이 없어요" sub="가게에 맡기면 사장님이 보내는 사진과 소식이 여기로 와요." />
        )
      ) : done.length ? (
        <View>
          {noReview ? (
            <View style={s.tip}>
              <Ionicons name="gift-outline" size={16} color={C.accText} />
              <Text style={s.tipT}>후기를 안 쓴 일이 {noReview}건 있어요. 가게마다 한 달에 한 번 500P를 드려요.</Text>
            </View>
          ) : null}
          {done.map((j, i) => {
            const m = shopOf(j.shopId);
            if (!m) return null;
            const wrote = reviews.some((r) => r.jobId === j.id);
            const thumb = j.photos.find((p) => p.kind === 'after')?.uri ?? withDefaults(m.shop.profile).coverUri;
            return (
              <Pressable
                key={j.id}
                onPress={() => router.push({ pathname: '/job/[id]', params: { id: j.id } })}
                style={[s.row, i > 0 && s.rowLine]}
                accessibilityRole="button"
                accessibilityLabel={`${m.shop.name} ${j.item} ${j.service}`}>
                {thumb ? <Image source={{ uri: thumb }} style={s.thumb} accessibilityIgnoresInvertColors /> : <View style={s.thumb} />}
                <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
                  <Text style={s.shop} numberOfLines={1}>
                    {m.shop.name}
                  </Text>
                  <Text style={s.meta} numberOfLines={1}>
                    {industryOf(m.shop.industry).name} · {j.item} · {j.service}
                  </Text>
                  <Text style={s.meta}>
                    {day(j.payment?.paidAt)} · {won(j.payment ? paidOf(j.payment) : totalOf(j))}
                  </Text>
                </View>
                {wrote ? (
                  <Text style={s.done}>후기 씀</Text>
                ) : (
                  <Pressable onPress={() => router.push({ pathname: '/review/[id]', params: { id: j.id } })} style={s.rv} accessibilityRole="button" accessibilityLabel={`${m.shop.name} 후기 쓰기`}>
                    <Text style={s.rvT}>후기 쓰기</Text>
                  </Pressable>
                )}
              </Pressable>
            );
          })}
        </View>
      ) : (
        <Empty icon="checkmark-done-outline" title="끝난 일이 아직 없어요" />
      )}
    </Screen>
  );
}

const s = StyleSheet.create({
  fill: { width: '100%', height: '100%' },
  bleed: { marginHorizontal: -20 },
  avs: { gap: 14, paddingHorizontal: 20, paddingVertical: 2 },
  avBtn: { alignItems: 'center', gap: 5, width: 68 },
  ring: { width: 66, height: 66, borderRadius: 33, padding: 3, borderWidth: 2, borderColor: C.line },
  ringHot: { borderColor: C.acc },
  ringSel: { borderColor: C.ink },
  avImg: { flex: 1, borderRadius: 30, overflow: 'hidden', backgroundColor: C.soft },
  avDot: { position: 'absolute', right: 4, top: 2, width: 14, height: 14, borderRadius: 7, backgroundColor: C.acc, borderWidth: 2, borderColor: '#fff' },
  avT: { fontSize: 12, color: C.ink, fontWeight: '600' },
  card: { backgroundColor: '#fff', borderRadius: 18, borderWidth: 1, borderColor: C.line, padding: 14, gap: 10 },
  cardHot: { borderColor: '#ffc9a8' },
  cardHead: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  text: { fontSize: 15, color: C.ink, lineHeight: 21 },
  h: { fontSize: 26, fontWeight: '800', color: C.ink, letterSpacing: -0.5 },
  tip: { flexDirection: 'row', alignItems: 'center', gap: 6, backgroundColor: C.accSoft, borderRadius: 12, padding: 10, marginBottom: 4 },
  tipT: { flex: 1, fontSize: 13, color: C.ink, fontWeight: '600' },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 12 },
  rowLine: { borderTopWidth: 1, borderTopColor: C.line },
  thumb: { width: 56, height: 56, borderRadius: 12, backgroundColor: C.soft },
  shop: { fontSize: 15, fontWeight: '800', color: C.ink },
  meta: { fontSize: 13, color: C.mut },
  done: { fontSize: 13, color: C.mut, fontWeight: '600' },
  rv: { backgroundColor: C.accSoft, borderRadius: 99, paddingHorizontal: 12, paddingVertical: 8 },
  rvT: { fontSize: 13, fontWeight: '800', color: C.accText },
});
