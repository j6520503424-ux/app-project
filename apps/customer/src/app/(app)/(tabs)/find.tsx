import Ionicons from '@expo/vector-icons/Ionicons';
import { colors as C, INDUSTRIES, industryOf, regionOf, Screen, useMarket, withDefaults, type IndustryId } from '@matgim/core';
import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Platform, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';

import { Empty, IND_ICON, rank, ShopRow } from '@/features/parts';

const POPULAR: IndustryId[] = ['carwash', 'pet', 'wash', 'phone', 'car', 'shoe', 'clean', 'aircon', 'pc', 'bag', 'move'];

/** 가게 찾기: 검색어 · 업종 동그라미 · 지역 → 가게 가로 카드 */
export default function Find() {
  const p = useLocalSearchParams<{ ind?: IndustryId }>();
  const { shops, region } = useMarket();
  const [q, setQ] = useState('');
  const [ind, setInd] = useState<IndustryId | undefined>(p.ind);
  const [all, setAll] = useState(false);
  // 다른 화면에서 업종을 골라 들어오면 그 업종으로 맞춘다 (탭은 살아 있어서 렌더 중에 맞춰 준다)
  const [seen, setSeen] = useState(p.ind);
  if (p.ind !== seen) {
    setSeen(p.ind);
    if (p.ind) {
      setInd(p.ind);
      if (!POPULAR.includes(p.ind)) setAll(true);
    }
  }
  const key = q.trim();
  const list = shops
    .filter((m) => region === '전국' || regionOf(m.shop.address) === region)
    .filter((m) => (ind ? m.shop.industry === ind : true))
    .filter((m) => {
      if (!key) return true;
      const prof = withDefaults(m.shop.profile);
      return [m.shop.name, m.shop.address, industryOf(m.shop.industry).name, ...prof.menu.map((x) => x.name), ...prof.tags].join(' ').includes(key);
    })
    .sort(rank);

  return (
    <Screen tabs>
      <View style={s.head}>
        <Text style={s.h} accessibilityRole="header">
          가게 찾기
        </Text>
        <Pressable onPress={() => router.push('/region')} style={s.region} accessibilityRole="button" accessibilityLabel={`지역 ${region} 바꾸기`}>
          <Ionicons name="location" size={16} color={C.accText} />
          <Text style={s.regionT}>{region}</Text>
          <Ionicons name="chevron-down" size={14} color={C.ink} />
        </Pressable>
      </View>
      <View style={s.search}>
        <Ionicons name="search" size={18} color={C.mut} />
        <TextInput
          value={q}
          onChangeText={setQ}
          placeholder="가게 이름, 작업 (예: 유리막, 액정)"
          placeholderTextColor="#9a9da5"
          style={[s.input, Platform.OS === 'web' && ({ outlineStyle: 'none' } as object)]}
          accessibilityLabel="가게 찾기"
          returnKeyType="search"
        />
        {q ? (
          <Pressable onPress={() => setQ('')} hitSlop={8} accessibilityRole="button" accessibilityLabel="지우기">
            <Ionicons name="close-circle" size={18} color="#b4b6bc" />
          </Pressable>
        ) : null}
      </View>

      {key ? null : (
        <View style={s.grid} accessibilityRole="radiogroup" accessibilityLabel="업종">
          {(all ? INDUSTRIES.map((i) => i.id) : POPULAR).map((id) => {
            const on = ind === id;
            return (
              <Pressable key={id} onPress={() => setInd(on ? undefined : id)} style={s.cat} accessibilityRole="radio" accessibilityState={{ checked: on }} accessibilityLabel={industryOf(id).name}>
                <View style={[s.catIco, on && s.catIcoOn]}>
                  <Ionicons name={IND_ICON[id]} size={24} color={on ? '#fff' : C.accText} />
                </View>
                <Text style={[s.catT, on && s.catTOn]} numberOfLines={1}>
                  {short(id)}
                </Text>
              </Pressable>
            );
          })}
          <Pressable onPress={() => setAll(!all)} style={s.cat} accessibilityRole="button" accessibilityLabel={all ? '업종 접기' : '업종 전체 보기'}>
            <View style={[s.catIco, { backgroundColor: C.soft }]}>
              <Ionicons name={all ? 'chevron-up' : 'apps'} size={22} color={C.ink} />
            </View>
            <Text style={s.catT}>{all ? '접기' : `전체 ${INDUSTRIES.length}`}</Text>
          </Pressable>
        </View>
      )}

      <View style={s.countRow}>
        <Text style={s.sec} accessibilityRole="header">
          {ind ? `${short(ind)} 가게` : key ? `'${key}' 찾은 가게` : '추천 가게'} <Text style={s.secN}>{list.length}곳</Text>
        </Text>
        {ind ? (
          <Pressable onPress={() => setInd(undefined)} hitSlop={8} accessibilityRole="button">
            <Text style={s.clear}>업종 풀기</Text>
          </Pressable>
        ) : null}
      </View>
      {list.length ? (
        <View style={{ gap: 10 }}>
          {list.map((m) => (
            <ShopRow key={m.shop.id} m={m} />
          ))}
        </View>
      ) : (
        <Empty icon="storefront-outline" title="찾는 가게가 없어요" sub={region !== '전국' ? `${region}에는 아직 이 업종 가게가 없어요. 지역을 '전국'으로 바꿔 보세요.` : '다른 말로 찾아보세요.'} />
      )}
    </Screen>
  );
}

const short = (id: IndustryId) => industryOf(id).name.split('·')[0];

const s = StyleSheet.create({
  head: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  h: { fontSize: 26, fontWeight: '800', color: C.ink, letterSpacing: -0.5 },
  region: { flexDirection: 'row', alignItems: 'center', gap: 4, backgroundColor: C.accSoft, borderRadius: 99, paddingHorizontal: 12, paddingVertical: 7 },
  regionT: { fontSize: 15, fontWeight: '800', color: C.ink },
  search: { flexDirection: 'row', alignItems: 'center', gap: 8, backgroundColor: C.soft, borderRadius: 14, paddingHorizontal: 14, height: 48 },
  input: { flex: 1, fontSize: 16, color: C.ink },
  grid: { flexDirection: 'row', flexWrap: 'wrap', rowGap: 16, paddingVertical: 6 },
  cat: { width: '25%', alignItems: 'center', gap: 6 },
  catIco: { width: 58, height: 58, borderRadius: 29, backgroundColor: C.accSoft, alignItems: 'center', justifyContent: 'center' },
  catIcoOn: { backgroundColor: C.acc },
  catT: { fontSize: 12, color: C.ink, fontWeight: '600' },
  catTOn: { color: C.accText, fontWeight: '800' },
  countRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline', gap: 8, marginTop: 4 },
  sec: { fontSize: 19, fontWeight: '800', color: C.ink, letterSpacing: -0.3 },
  secN: { fontSize: 15, color: C.mut, fontWeight: '700' },
  clear: { fontSize: 13, color: C.accText, fontWeight: '700' },
});
