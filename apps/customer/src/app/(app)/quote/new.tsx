import Ionicons from '@expo/vector-icons/Ionicons';
import { addDaysYmd, Btn, checkRequest, colors as C, dateLabel, Field, industryOf, QUOTE_RULES, Screen, useMarket, ymd } from '@matgim/core';
import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Image, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import { notify, run } from '@/features/notify';
import { Empty } from '@/features/parts';
import { pickPhotos } from '@/features/photos';

/** 견적 받기: 어떤 일 · 어디·얼마나 · 자세히 · 사진 · 원하는 날. 가게가 보고 견적서로 답한다. */
export default function NewQuote() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { shopOf, requestQuote } = useMarket();
  const m = shopOf(id);
  const ind = industryOf(m?.shop.industry);
  const [title, setTitle] = useState('');
  const [area, setArea] = useState('');
  const [detail, setDetail] = useState('');
  const [want, setWant] = useState('');
  const [photos, setPhotos] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  if (!m) return <Screen onBack={() => router.back()} title="견적 받기"><Empty icon="storefront-outline" title="가게를 찾지 못했어요" /></Screen>;

  const today = ymd(new Date());
  const x = { title, area, detail, wantDate: want, photos };
  const why = checkRequest(x);
  const add = async (from: 'camera' | 'library') => {
    const got = await pickPhotos(from, true);
    if (got.length) setPhotos([...photos, ...got].slice(0, QUOTE_RULES.photos));
  };
  const send = () =>
    run(async () => {
      setBusy(true);
      try {
        const q = await requestQuote(m.shop.id, x);
        notify('견적을 요청했어요', `${m.shop.name}에서 보고 견적을 보내면 알려 드려요.`);
        router.replace({ pathname: '/quote/[id]', params: { id: q.id } });
      } finally {
        setBusy(false);
      }
    });

  return (
    <Screen
      onBack={() => router.back()}
      title="견적 받기"
      footer={<Btn label={title.trim().length < 2 ? '어떤 일인지 적어 주세요' : `${m.shop.name}에 견적 요청`} disabled={!!why} busy={busy} onPress={send} />}>
      <Text style={s.lead}>
        <Text style={s.b}>{m.shop.name}</Text>에 사진과 내용을 보내면, 가게가 보고 견적서로 답해요. 견적을 수락하기 전까지는 돈이 나가지 않아요.
      </Text>

      <Field label="어떤 일인가요?" value={title} onChangeText={setTitle} maxLength={QUOTE_RULES.title} placeholder={`예: ${ind.serviceHint}`} />
      <Field label="어디·얼마나 (선택)" value={area} onChangeText={setArea} maxLength={QUOTE_RULES.area} placeholder={`예: ${ind.itemHint}`} hint="정확한 주소는 가게가 연락할 때 알려 주세요." />
      <Field
        label="자세히 (선택)"
        value={detail}
        onChangeText={setDetail}
        maxLength={QUOTE_RULES.detail}
        multiline
        style={{ minHeight: 96, textAlignVertical: 'top' }}
        placeholder="지금 상태, 원하는 것, 걱정되는 점을 적어 주세요."
      />

      <Text style={s.lbl}>사진 (선택, {QUOTE_RULES.photos}장까지)</Text>
      <Text style={s.hint}>사진이 있으면 더 정확한 견적을 받을 수 있어요. 사진은 이 가게만 봐요.</Text>
      <View style={s.phs}>
        {photos.map((u, i) => (
          <View key={u + i}>
            <Image source={{ uri: u }} style={s.ph} accessibilityLabel={`사진 ${i + 1}`} />
            <Pressable onPress={() => setPhotos(photos.filter((_, k) => k !== i))} style={s.x} accessibilityRole="button" accessibilityLabel={`사진 ${i + 1} 빼기`} hitSlop={6}>
              <Ionicons name="close" size={14} color="#fff" />
            </Pressable>
          </View>
        ))}
        {photos.length < QUOTE_RULES.photos ? (
          <>
            <Pressable onPress={() => add('camera')} style={[s.ph, s.add]} accessibilityRole="button" accessibilityLabel="사진 찍기">
              <Ionicons name="camera-outline" size={22} color={C.mut} />
              <Text style={s.addT}>찍기</Text>
            </Pressable>
            <Pressable onPress={() => add('library')} style={[s.ph, s.add]} accessibilityRole="button" accessibilityLabel="앨범에서 고르기">
              <Ionicons name="images-outline" size={22} color={C.mut} />
              <Text style={s.addT}>앨범</Text>
            </Pressable>
          </>
        ) : null}
      </View>

      <Text style={s.lbl}>원하는 시작 날 (선택)</Text>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={s.days}>
        <Chip text="상관없음" on={!want} onPress={() => setWant('')} />
        {[3, 7, 14, 21, 30, 45, 60].map((n) => {
          const d = addDaysYmd(today, n);
          return <Chip key={d} text={`${dateLabel(d, true)}쯤`} on={want === d} onPress={() => setWant(d)} />;
        })}
      </ScrollView>
      {why && title.trim().length >= 2 ? <Text style={s.err}>{why}</Text> : null}
    </Screen>
  );
}

function Chip({ text, on, onPress }: { text: string; on: boolean; onPress: () => void }) {
  return (
    <Pressable onPress={onPress} style={[s.chip, on && s.chipOn]} accessibilityRole="radio" accessibilityState={{ checked: on }}>
      <Text style={[s.chipT, on && s.chipTOn]}>{text}</Text>
    </Pressable>
  );
}

const s = StyleSheet.create({
  lead: { fontSize: 14, color: C.mut, lineHeight: 21 },
  b: { color: C.ink, fontWeight: '800' },
  lbl: { fontSize: 14, fontWeight: '700', color: C.ink, marginTop: 4 },
  hint: { fontSize: 13, color: C.mut, marginTop: -6 },
  phs: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  ph: { width: 84, height: 84, borderRadius: 12, backgroundColor: C.soft },
  add: { alignItems: 'center', justifyContent: 'center', gap: 2, borderWidth: 1.5, borderColor: C.line, borderStyle: 'dashed', backgroundColor: '#fff' },
  addT: { fontSize: 12, color: C.mut, fontWeight: '700' },
  x: { position: 'absolute', top: 4, right: 4, width: 22, height: 22, borderRadius: 11, backgroundColor: 'rgba(0,0,0,.55)', alignItems: 'center', justifyContent: 'center' },
  days: { gap: 8, paddingRight: 8 },
  chip: { minHeight: 40, paddingHorizontal: 14, borderRadius: 12, borderWidth: 1.5, borderColor: C.line, justifyContent: 'center', backgroundColor: '#fff' },
  chipOn: { borderColor: C.accText, backgroundColor: C.accSoft },
  chipT: { fontSize: 14, color: C.ink, fontWeight: '600' },
  chipTOn: { color: C.accText },
  err: { fontSize: 13, color: C.danger },
});
