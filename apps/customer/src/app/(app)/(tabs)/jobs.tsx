import Ionicons from '@expo/vector-icons/Ionicons';
import { colors as C, industryOf, pendingExtra, Screen, totalOf, useMarket, withDefaults, won } from '@matgim/core';
import { router } from 'expo-router';
import { useState } from 'react';
import { Image, Pressable, StyleSheet, Text, View } from 'react-native';

import { Empty, JobCard, Segment } from '@/features/parts';

const day = (iso?: string) => {
  if (!iso) return '';
  const d = new Date(iso);
  return `${d.getMonth() + 1}.${d.getDate()}`;
};

/** 맡긴 일: 진행 중(답할 것 먼저) / 끝난 일(후기 안 쓴 것 표시) */
export default function Jobs() {
  const { jobs, shopOf, reviews } = useMarket();
  const [tab, setTab] = useState<'on' | 'done'>('on');
  const on = jobs
    .filter((j) => j.stage < 4)
    .sort((a, b) => Number(!!pendingExtra(b) || b.stage === 3) - Number(!!pendingExtra(a) || a.stage === 3) || b.updatedAt.localeCompare(a.updatedAt));
  const done = jobs.filter((j) => j.stage >= 4).sort((a, b) => (b.payment?.paidAt ?? b.updatedAt).localeCompare(a.payment?.paidAt ?? a.updatedAt));
  const noReview = done.filter((j) => !reviews.some((r) => r.jobId === j.id)).length;

  return (
    <Screen tabs>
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
          on.map((j) => {
            const m = shopOf(j.shopId);
            return m ? <JobCard key={j.id} j={j} m={m} /> : null;
          })
        ) : (
          <Empty icon="receipt-outline" title="진행 중인 일이 없어요" sub="가게에 맡기면 여기서 실시간으로 볼 수 있어요." />
        )
      ) : done.length ? (
        <View>
          {noReview ? (
            <View style={s.tip}>
              <Ionicons name="gift-outline" size={16} color={C.accText} />
              <Text style={s.tipT}>후기를 안 쓴 일이 {noReview}건 있어요. 쓰면 하나에 500P!</Text>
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
                    {day(j.payment?.paidAt)} · {won(j.payment?.total ?? totalOf(j))}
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
