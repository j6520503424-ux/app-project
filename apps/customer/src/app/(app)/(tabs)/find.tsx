import Ionicons from '@expo/vector-icons/Ionicons';
import { colors as C, INDUSTRIES, INDUSTRY_GROUPS, industryOf, regionOf, Screen, useMarket, withDefaults, type IndustryGroup, type IndustryId } from '@matgim/core';
import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';

import { Empty, IND_ICON, rank, ShopCard } from '@/features/parts';

const POPULAR: IndustryId[] = ['carwash', 'pet', 'wash', 'phone', 'car', 'shoe', 'clean', 'aircon', 'pc', 'bag', 'move'];

/** 가게 찾기: 검색어 · 업종 묶음 · 업종 · 지역 */
export default function Find() {
  const p = useLocalSearchParams<{ ind?: IndustryId }>();
  const { shops, region } = useMarket();
  const [q, setQ] = useState('');
  const [ind, setInd] = useState<IndustryId | undefined>(p.ind);
  const [all, setAll] = useState(false);
  const [group, setGroup] = useState<IndustryGroup | undefined>(p.ind ? industryOf(p.ind).group : undefined);
  // 다른 화면에서 업종을 골라 들어오면 그 업종으로 맞춘다 (탭은 살아 있어서 렌더 중에 맞춰 준다)
  const [seen, setSeen] = useState(p.ind);
  if (p.ind !== seen) {
    setSeen(p.ind);
    if (p.ind) {
      setInd(p.ind);
      setGroup(industryOf(p.ind).group);
    }
  }
  const key = q.trim();
  const list = shops
    .filter((m) => region === '전국' || regionOf(m.shop.address) === region)
    .filter((m) => (ind ? m.shop.industry === ind : group ? industryOf(m.shop.industry).group === group : true))
    .filter((m) => {
      if (!key) return true;
      const prof = withDefaults(m.shop.profile);
      return [m.shop.name, m.shop.address, industryOf(m.shop.industry).name, ...prof.menu.map((x) => x.name), ...prof.tags].join(' ').includes(key);
    })
    .sort(rank);
  const inds = INDUSTRIES.filter((i) => !group || i.group === group);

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

      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={s.chips}>
        {[undefined, ...INDUSTRY_GROUPS].map((g) => {
          const on = group === g;
          return (
            <Pressable
              key={g ?? 'all'}
              onPress={() => {
                setGroup(g);
                setInd(undefined);
              }}
              style={[s.chip, on && s.chipOn]}
              accessibilityRole="radio"
              accessibilityState={{ checked: on }}>
              <Text style={[s.chipT, on && s.chipTOn]}>{g ?? '전체'}</Text>
            </Pressable>
          );
        })}
      </ScrollView>

      {!group && !ind && !key ? (
        <View style={s.grid}>
          {POPULAR.map((id) => (
            <Pressable key={id} onPress={() => { setInd(id); setGroup(industryOf(id).group); }} style={s.cat} accessibilityRole="button" accessibilityLabel={industryOf(id).name}>
              <View style={s.catIco}>
                <Ionicons name={IND_ICON[id]} size={22} color={C.ink} />
              </View>
              <Text style={s.catT} numberOfLines={1}>
                {industryOf(id).name.split('·')[0]}
              </Text>
            </Pressable>
          ))}
          <Pressable onPress={() => setAll(!all)} style={s.cat} accessibilityRole="button" accessibilityLabel="업종 전체 보기">
            <View style={[s.catIco, { backgroundColor: C.accSoft }]}>
              <Ionicons name={all ? 'chevron-up' : 'apps'} size={22} color={C.accText} />
            </View>
            <Text style={s.catT}>{all ? '접기' : `전체 ${INDUSTRIES.length}`}</Text>
          </Pressable>
        </View>
      ) : null}

      {group || ind || key || all ? (
      <View style={s.inds}>
        {inds.map((i) => {
          const on = ind === i.id;
          return (
            <Pressable key={i.id} onPress={() => setInd(on ? undefined : i.id)} style={[s.ind, on && s.indOn]} accessibilityRole="radio" accessibilityState={{ checked: on }} accessibilityLabel={i.name}>
              <Ionicons name={IND_ICON[i.id]} size={14} color={on ? '#fff' : C.ink} />
              <Text style={[s.indT, on && { color: '#fff' }]}>{i.name}</Text>
            </Pressable>
          );
        })}
      </View>
      ) : null}

      <View style={s.countRow}>
        <Text style={s.count}>
          {region} · 가게 {list.length}곳
        </Text>
        <Text style={s.trust}>맡길 때 사진 · 추가금은 동의해야만</Text>
      </View>
      {list.length ? (
        <View style={s.shops}>
          {list.map((m) => (
            <ShopCard key={m.shop.id} m={m} style={s.cell} />
          ))}
        </View>
      ) : (
        <Empty icon="storefront-outline" title="찾는 가게가 없어요" sub={region !== '전국' ? `${region}에는 아직 이 업종 가게가 없어요. 지역을 '전국'으로 바꿔 보세요.` : '다른 말로 찾아보세요.'} />
      )}
    </Screen>
  );
}

const s = StyleSheet.create({
  head: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  h: { fontSize: 26, fontWeight: '800', color: C.ink, letterSpacing: -0.5 },
  region: { flexDirection: 'row', alignItems: 'center', gap: 4, backgroundColor: C.accSoft, borderRadius: 99, paddingHorizontal: 12, paddingVertical: 7 },
  regionT: { fontSize: 15, fontWeight: '800', color: C.ink },
  countRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline', gap: 8, flexWrap: 'wrap' },
  trust: { fontSize: 12, color: C.mut },
  search: { flexDirection: 'row', alignItems: 'center', gap: 8, backgroundColor: C.soft, borderRadius: 14, paddingHorizontal: 14, height: 48 },
  input: { flex: 1, fontSize: 16, color: C.ink },
  chips: { gap: 6, paddingRight: 20 },
  chip: { paddingHorizontal: 13, height: 34, borderRadius: 99, borderWidth: 1, borderColor: C.line, alignItems: 'center', justifyContent: 'center', flexDirection: 'row', gap: 4 },
  chipOn: { backgroundColor: C.ink, borderColor: C.ink },
  chipT: { fontSize: 13, fontWeight: '700', color: C.ink },
  chipTOn: { color: '#fff' },
  grid: { flexDirection: 'row', flexWrap: 'wrap', rowGap: 14, paddingVertical: 4 },
  cat: { width: '25%', alignItems: 'center', gap: 6 },
  catIco: { width: 52, height: 52, borderRadius: 18, backgroundColor: C.soft, alignItems: 'center', justifyContent: 'center' },
  catT: { fontSize: 12, color: C.ink, fontWeight: '600' },
  inds: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  ind: { flexDirection: 'row', alignItems: 'center', gap: 5, backgroundColor: C.soft, borderRadius: 10, paddingHorizontal: 10, paddingVertical: 7 },
  indOn: { backgroundColor: C.acc },
  indT: { fontSize: 13, color: C.ink, fontWeight: '600' },
  count: { fontSize: 13, color: C.mut, fontWeight: '600' },
  shops: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  cell: { width: '48.4%' },
});
