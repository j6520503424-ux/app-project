import Ionicons from '@expo/vector-icons/Ionicons';
import { Btn, colors as C, commas, Field, POINT_RULES, reviewPointsFor, Screen, useMarket, vestAt } from '@matgim/core';
import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Image, Pressable, StyleSheet, Text, View } from 'react-native';

import { notify, run } from '@/features/notify';
import { Empty } from '@/features/parts';
import { pickPhotos } from '@/features/photos';

const WORDS = ['', '아쉬워요', '그저 그래요', '괜찮아요', '좋아요', '최고예요'];
const MAX_PHOTOS = 5;

const md = (iso: string) => new Date(iso).toLocaleDateString('ko-KR', { month: 'long', day: 'numeric' });

/** 후기 쓰기: 별점 · 글(10자 이상) · 사진 → 500P (같은 가게는 한 달에 한 번). 포인트 지급 후기라고 표시된다. */
export default function WriteReview() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { jobs, shopOf, reviews, writeReview } = useMarket();
  const [rating, setRating] = useState(0);
  const [text, setText] = useState('');
  const [photos, setPhotos] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const j = jobs.find((x) => x.id === id);
  const m = shopOf(j?.shopId);
  const done = reviews.some((r) => r.jobId === id);
  if (!j || !m || !j.payment || done)
    return (
      <Screen onBack={() => router.back()} title="후기 쓰기">
        <Empty icon="chatbubble-ellipses-outline" title={done ? '이미 후기를 썼어요' : '결제가 끝나면 후기를 쓸 수 있어요'} />
      </Screen>
    );
  const len = text.trim().length;
  const ok = rating > 0 && len >= 10;
  const add = () =>
    run(async () => {
      const got = await pickPhotos('library', true);
      if (got.length) setPhotos((p) => [...p, ...got].slice(0, MAX_PHOTOS));
    });
  const pts = reviewPointsFor(j.payment.total, { shopId: j.shopId, mine: reviews });
  const send = () =>
    run(async () => {
      setBusy(true);
      try {
        await writeReview(j.id, { rating: rating as 1 | 2 | 3 | 4 | 5, text, photos });
        const when = vestAt(j.payment?.paidAt ?? new Date().toISOString(), new Date().toISOString());
        const later = new Date(when).getTime() > Date.now() + 60000;
        notify(
          pts ? (later ? `후기 고마워요 · ${commas(pts)}P는 ${md(when)}에 들어와요` : `후기 고마워요 · ${commas(pts)}P 받았어요`) : '후기 고마워요',
          `${m.shop.name} 사장님께 후기가 전해졌어요.`,
        );
        router.back();
      } finally {
        setBusy(false);
      }
    });

  return (
    <Screen onBack={() => router.back()} title="후기 쓰기" footer={<Btn label={ok ? (pts ? `후기 올리고 ${pts}P 받기` : '후기 올리기') : rating ? '10자 이상 써 주세요' : '별점을 골라 주세요'} onPress={send} disabled={!ok} busy={busy} />}>
      <View>
        <Text style={s.shop}>{m.shop.name}</Text>
        <Text style={s.h} accessibilityRole="header">
          {j.service}, 어떠셨어요?
        </Text>
      </View>

      <View style={s.starWrap} accessibilityRole="radiogroup" accessibilityLabel="별점">
        <View style={s.stars}>
          {[1, 2, 3, 4, 5].map((n) => (
            <Pressable key={n} onPress={() => setRating(n)} hitSlop={4} accessibilityRole="radio" accessibilityLabel={`별 ${n}개`} accessibilityState={{ checked: rating === n }}>
              <Ionicons name={n <= rating ? 'star' : 'star-outline'} size={40} color={n <= rating ? '#ffb400' : '#cfd1d6'} />
            </Pressable>
          ))}
        </View>
        <Text style={s.word}>{WORDS[rating] || '별을 눌러 골라 주세요'}</Text>
      </View>

      <Field
        label="어땠는지 알려 주세요"
        value={text}
        onChangeText={setText}
        multiline
        maxLength={500}
        placeholder="작업 결과, 친절함, 시간 약속 등 다른 손님께 도움이 될 이야기를 써 주세요."
        style={{ minHeight: 120, textAlignVertical: 'top' }}
        hint={`${len}자 · 10자 이상`}
      />

      <View style={{ gap: 8 }}>
        <Text style={s.sec}>사진 (선택 · 최대 {MAX_PHOTOS}장)</Text>
        <View style={s.photos}>
          {photos.map((u, i) => (
            <View key={u + i}>
              <Image source={{ uri: u }} style={s.ph} accessibilityLabel={`후기 사진 ${i + 1}`} />
              <Pressable onPress={() => setPhotos((p) => p.filter((_, k) => k !== i))} style={s.del} accessibilityRole="button" accessibilityLabel={`사진 ${i + 1} 빼기`}>
                <Ionicons name="close" size={14} color="#fff" />
              </Pressable>
            </View>
          ))}
          {photos.length < MAX_PHOTOS ? (
            <Pressable onPress={add} style={[s.ph, s.addPh]} accessibilityRole="button" accessibilityLabel="사진 넣기">
              <Ionicons name="camera-outline" size={24} color={C.mut} />
              <Text style={s.addT}>사진 넣기</Text>
            </Pressable>
          ) : null}
        </View>
      </View>

      <View style={s.pt}>
        <Ionicons name="gift-outline" size={18} color={C.accText} />
        <Text style={s.ptT}>
          {pts
            ? `후기를 쓰면 ${commas(pts)}P를 드려요. 결제 ${POINT_RULES.vestDays}일 뒤(${md(vestAt(j.payment.paidAt, j.payment.paidAt))})에 들어오고 1년 동안 쓸 수 있어요. 포인트를 받은 후기에는 “포인트 지급 후기”라고 함께 표시돼요. 별점과 상관없이 똑같이 드려요.`
            : j.payment.total > 0 ? '이 가게에서는 이번 달 후기 포인트를 이미 받았어요. 후기 포인트는 같은 가게에서 한 달에 한 번 드려요. 후기는 다른 손님에게 큰 도움이 돼요.' : '무료로 받은 작업이라 후기 포인트는 없어요. 후기는 다른 손님에게 큰 도움이 돼요.'}
        </Text>
      </View>
    </Screen>
  );
}

const s = StyleSheet.create({
  shop: { fontSize: 14, color: C.mut, fontWeight: '600' },
  h: { fontSize: 22, fontWeight: '800', color: C.ink, letterSpacing: -0.4, marginTop: 2 },
  starWrap: { alignItems: 'center', gap: 6, paddingVertical: 8 },
  stars: { flexDirection: 'row', gap: 8 },
  word: { fontSize: 15, fontWeight: '700', color: C.ink },
  sec: { fontSize: 15, fontWeight: '700', color: C.ink },
  photos: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  ph: { width: 76, height: 76, borderRadius: 12, backgroundColor: C.soft },
  addPh: { alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: C.line, borderStyle: 'dashed', gap: 2 },
  addT: { fontSize: 12, color: C.mut },
  del: { position: 'absolute', top: 4, right: 4, width: 22, height: 22, borderRadius: 11, backgroundColor: 'rgba(0,0,0,0.55)', alignItems: 'center', justifyContent: 'center' },
  pt: { flexDirection: 'row', gap: 8, backgroundColor: C.accSoft, borderRadius: 14, padding: 12 },
  ptT: { flex: 1, fontSize: 13, color: C.ink, lineHeight: 19 },
});
