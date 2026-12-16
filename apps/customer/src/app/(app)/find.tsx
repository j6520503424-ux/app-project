import Ionicons from '@expo/vector-icons/Ionicons';
import { colors as C, INDUSTRIES, INDUSTRY_GROUPS, industryOf, regionOf, Screen, useMarket, withDefaults, type IndustryGroup, type IndustryId } from '@matgim/core';
import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';

import { Empty, IND_ICON, rank, ShopCard } from '@/features/parts';

/** 가게 찾기: 검색어 · 업종 묶음 · 업종 · 지역 */
export default function Find() {
  const p = useLocalSearchParams<{ ind?: IndustryId }>();
  const { shops, region } = useMarket();
  const [q, setQ] = useState('');
  const [ind, setInd] = useState<IndustryId | undefined>(p.ind);
  const [group, setGroup] = useState<IndustryGroup | undefined>(p.ind ? industryOf(p.ind).group : undefined);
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
    <Screen onBack={() => router.back()} title="가게 찾기">
      <View style={s.search}>
        <Ionicons name="search" size={18} color={C.mut} />
        <TextInput
          value={q}
          onChangeText={setQ}
          autoFocus={!p.ind}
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
        <Pressable onPress={() => router.push('/region')} style={[s.chip, s.regionChip]} accessibilityRole="button" accessibilityLabel={`지역 ${region}`}>
          <Ionicons name="location" size={13} color={C.accText} />
          <Text style={[s.chipT, { color: C.accText }]}>{region}</Text>
        </Pressable>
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

      <Text style={s.count}>
        {region === '전국' ? '전국' : region} · 가게 {list.length}곳
      </Text>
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
  search: { flexDirection: 'row', alignItems: 'center', gap: 8, backgroundColor: C.soft, borderRadius: 14, paddingHorizontal: 14, height: 48 },
  input: { flex: 1, fontSize: 16, color: C.ink },
  chips: { gap: 6, paddingRight: 20 },
  chip: { paddingHorizontal: 13, height: 34, borderRadius: 99, borderWidth: 1, borderColor: C.line, alignItems: 'center', justifyContent: 'center', flexDirection: 'row', gap: 4 },
  regionChip: { backgroundColor: C.accSoft, borderColor: '#ffd8c2' },
  chipOn: { backgroundColor: C.ink, borderColor: C.ink },
  chipT: { fontSize: 13, fontWeight: '700', color: C.ink },
  chipTOn: { color: '#fff' },
  inds: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  ind: { flexDirection: 'row', alignItems: 'center', gap: 5, backgroundColor: C.soft, borderRadius: 10, paddingHorizontal: 10, paddingVertical: 7 },
  indOn: { backgroundColor: C.acc },
  indT: { fontSize: 13, color: C.ink, fontWeight: '600' },
  count: { fontSize: 13, color: C.mut, fontWeight: '600' },
  shops: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  cell: { width: '48.4%' },
});
