import { colors as C, Screen, useMarket } from '@matgim/core';
import { router } from 'expo-router';
import { Image, Pressable, StyleSheet, Text, View } from 'react-native';

import { Empty, Stars } from '@/features/parts';
import { useViewer } from '@/features/viewer';

const day = (iso: string) => {
  const d = new Date(iso);
  return `${d.getFullYear()}.${d.getMonth() + 1}.${d.getDate()}`;
};

/** 내가 쓴 후기: 가게 · 별 · 글 · 사진 · 사장님 답글 */
export default function MyReviews() {
  const { reviews, shopOf, jobs } = useMarket();
  const viewer = useViewer();
  const list = [...reviews].sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  const todo = jobs.filter((j) => j.stage >= 4 && j.payment && !reviews.some((r) => r.jobId === j.id));
  return (
    <Screen onBack={() => router.back()} title={`내 후기 ${list.length}`}>
      {todo.length ? (
        <Pressable onPress={() => router.push({ pathname: '/review/[id]', params: { id: todo[0].id } })} style={s.todo} accessibilityRole="button">
          <Text style={s.todoT}>아직 안 쓴 후기 {todo.length}건 · 가게마다 한 달에 한 번 500P</Text>
          <Text style={s.todoL}>쓰기 ›</Text>
        </Pressable>
      ) : null}
      {list.length ? (
        list.map((r) => {
          const m = shopOf(r.shopId);
          return (
            <View key={r.id} style={s.card}>
              <Pressable onPress={() => m && router.push({ pathname: '/shop/[id]', params: { id: m.shop.id } })} accessibilityRole="button" accessibilityLabel={`${m?.shop.name ?? '가게'} 보기`}>
                <Text style={s.shop}>{m?.shop.name ?? '문 닫은 가게'} ›</Text>
              </Pressable>
              <View style={s.top}>
                <Stars n={r.rating} />
                <Text style={s.meta}>
                  {r.service} · {day(r.createdAt)}
                </Text>
              </View>
              <Text style={s.text}>{r.text}</Text>
              {r.photos.length ? (
                <View style={{ flexDirection: 'row', gap: 6 }}>
                  {r.photos.map((u, i) => (
                    <Pressable key={u + i} onPress={() => viewer.open(r.photos, i)} accessibilityRole="button" accessibilityLabel="후기 사진 크게 보기">
                      <Image source={{ uri: u }} style={s.img} accessibilityIgnoresInvertColors />
                    </Pressable>
                  ))}
                </View>
              ) : null}
              {r.points ? <Text style={s.pt}>포인트 지급 후기 · {r.points}P 받음</Text> : null}
              {r.reply ? (
                <View style={s.reply}>
                  <Text style={s.replyH}>사장님 답글</Text>
                  <Text style={s.text}>{r.reply.text}</Text>
                </View>
              ) : null}
            </View>
          );
        })
      ) : (
        <Empty icon="star-outline" title="아직 쓴 후기가 없어요" sub="맡긴 일이 끝나고 결제하면 후기를 쓸 수 있어요." />
      )}
      {viewer.node}
    </Screen>
  );
}

const s = StyleSheet.create({
  todo: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', backgroundColor: C.accSoft, borderRadius: 14, padding: 14 },
  todoT: { flex: 1, fontSize: 14, fontWeight: '700', color: C.ink },
  todoL: { fontSize: 14, fontWeight: '800', color: C.accText },
  card: { backgroundColor: '#fff', borderWidth: 1, borderColor: C.line, borderRadius: 16, padding: 14, gap: 8 },
  shop: { fontSize: 16, fontWeight: '800', color: C.ink },
  top: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  meta: { fontSize: 12, color: C.mut },
  text: { fontSize: 14, color: C.ink, lineHeight: 20 },
  img: { width: 76, height: 76, borderRadius: 10, backgroundColor: C.soft },
  pt: { fontSize: 11, color: C.mut, fontWeight: '600' },
  reply: { backgroundColor: C.soft, borderRadius: 10, padding: 10, gap: 2 },
  replyH: { fontSize: 12, fontWeight: '700', color: C.mut },
});
