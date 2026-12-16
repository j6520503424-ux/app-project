import Ionicons from '@expo/vector-icons/Ionicons';
import { colors as C, INDUSTRIES, industryOf, openState, regionOf, reviewSummary, Screen, useMarket, withDefaults, type IndustryId, type MarketShop } from '@matgim/core';
import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Image, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';

import { Empty, IND_ICON, minPrice, rank, ShopRow } from '@/features/parts';

const POPULAR: IndustryId[] = ['carwash', 'pet', 'wash', 'phone', 'car', 'shoe', 'clean', 'aircon', 'pc', 'bag', 'move'];

/** 가게 찾기: 검색어 · 업종 동그라미 · 지역 → 가게 가로 카드 */
export default function Find() {
  const p = useLocalSearchParams<{ ind?: IndustryId }>();
  const { shops, region, searches, addSearch, clearSearches, recent, shopOf } = useMarket();
  const [sort, setSort] = useState<keyof typeof SORTS>('rec');
  const [openOnly, setOpenOnly] = useState(false);
  const [focus, setFocus] = useState(false);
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
    .filter((m) => !openOnly || openState(withDefaults(m.shop.profile).hours).open)
    .sort(SORTS[sort].fn);
  const seenShops = recent.map((id) => shopOf(id)).filter((m) => !!m).slice(0, 8);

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
          onFocus={() => setFocus(true)}
          onBlur={() => {
            setFocus(false);
            addSearch(q).catch(() => {});
          }}
          onSubmitEditing={() => addSearch(q).catch(() => {})}
        />
        {q ? (
          <Pressable onPress={() => setQ('')} hitSlop={8} accessibilityRole="button" accessibilityLabel="지우기">
            <Ionicons name="close-circle" size={18} color="#b4b6bc" />
          </Pressable>
        ) : null}
      </View>

      {!key && focus && searches.length ? (
        <View style={s.recentQ}>
          <View style={s.rqHead}>
            <Text style={s.rqK}>최근 검색</Text>
            <Pressable onPress={() => clearSearches().catch(() => {})} hitSlop={8} accessibilityRole="button">
              <Text style={s.rqClear}>모두 지우기</Text>
            </Pressable>
          </View>
          <View style={s.rqList}>
            {searches.map((w) => (
              <Pressable key={w} onPress={() => setQ(w)} style={s.rq} accessibilityRole="button" accessibilityLabel={`${w} 다시 찾기`}>
                <Ionicons name="time-outline" size={13} color={C.mut} />
                <Text style={s.rqT}>{w}</Text>
              </Pressable>
            ))}
          </View>
        </View>
      ) : null}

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

      {!key && !ind && seenShops.length ? (
        <View style={{ gap: 8 }}>
          <View style={s.countRow}>
            <Text style={s.sec}>최근 본 가게</Text>
            <Pressable onPress={() => router.push({ pathname: '/saved', params: { tab: 'recent' } })} hitSlop={8} accessibilityRole="button">
              <Text style={s.clear}>전체 ›</Text>
            </Pressable>
          </View>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} style={s.bleed} contentContainerStyle={s.bleedIn}>
            {seenShops.map((m) => {
              const cover = withDefaults(m.shop.profile).coverUri;
              return (
                <Pressable key={m.shop.id} onPress={() => router.push({ pathname: '/shop/[id]', params: { id: m.shop.id } })} style={s.seen} accessibilityRole="button" accessibilityLabel={`${m.shop.name} 다시 보기`}>
                  <View style={s.seenImg}>{cover ? <Image source={{ uri: cover }} style={s.fill} accessibilityIgnoresInvertColors /> : null}</View>
                  <Text style={s.seenT} numberOfLines={1}>
                    {m.shop.name}
                  </Text>
                </Pressable>
              );
            })}
          </ScrollView>
        </View>
      ) : null}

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
      <ScrollView horizontal showsHorizontalScrollIndicator={false} style={s.bleed} contentContainerStyle={[s.bleedIn, { gap: 6 }]}>
        <Pressable onPress={() => setOpenOnly(!openOnly)} style={[s.sort, openOnly && s.sortOn]} accessibilityRole="switch" accessibilityState={{ checked: openOnly }}>
          <View style={[s.openDot, openOnly && { backgroundColor: '#fff' }]} />
          <Text style={[s.sortT, openOnly && s.sortTOn]}>영업 중만</Text>
        </Pressable>
        <View style={s.sep} />
        {(Object.keys(SORTS) as (keyof typeof SORTS)[]).map((k) => (
          <Pressable key={k} onPress={() => setSort(k)} style={[s.sort, sort === k && s.sortOn]} accessibilityRole="radio" accessibilityState={{ checked: sort === k }}>
            <Text style={[s.sortT, sort === k && s.sortTOn]}>{SORTS[k].label}</Text>
          </Pressable>
        ))}
      </ScrollView>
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

const rating = (m: MarketShop) => reviewSummary(m.reviews);
const SORTS = {
  rec: { label: '추천순', fn: rank },
  review: { label: '후기 많은 순', fn: (a: MarketShop, b: MarketShop) => rating(b).count - rating(a).count || rank(a, b) },
  star: { label: '별점 높은 순', fn: (a: MarketShop, b: MarketShop) => (rating(b).count ? rating(b).avg : 0) - (rating(a).count ? rating(a).avg : 0) || rank(a, b) },
  price: { label: '가격 낮은 순', fn: (a: MarketShop, b: MarketShop) => (minPrice(a) || 1e12) - (minPrice(b) || 1e12) || rank(a, b) },
};

const short = (id: IndustryId) => industryOf(id).name.split('·')[0];

const s = StyleSheet.create({
  fill: { width: '100%', height: '100%' },
  bleed: { marginHorizontal: -20, flexGrow: 0 },
  bleedIn: { gap: 10, paddingHorizontal: 20 },
  recentQ: { gap: 8 },
  rqHead: { flexDirection: 'row', justifyContent: 'space-between' },
  rqK: { fontSize: 13, fontWeight: '700', color: C.ink },
  rqClear: { fontSize: 12, color: C.mut },
  rqList: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  rq: { flexDirection: 'row', alignItems: 'center', gap: 4, borderWidth: 1, borderColor: C.line, borderRadius: 99, paddingHorizontal: 10, paddingVertical: 6 },
  rqT: { fontSize: 13, color: C.ink },
  seen: { width: 96, gap: 5 },
  seenImg: { width: 96, height: 72, borderRadius: 12, overflow: 'hidden', backgroundColor: C.soft },
  seenT: { fontSize: 12, fontWeight: '700', color: C.ink },
  sort: { flexDirection: 'row', alignItems: 'center', gap: 5, height: 32, paddingHorizontal: 12, borderRadius: 99, borderWidth: 1, borderColor: C.line, backgroundColor: '#fff' },
  sortOn: { backgroundColor: C.ink, borderColor: C.ink },
  sortT: { fontSize: 13, fontWeight: '600', color: C.ink },
  sortTOn: { color: '#fff' },
  openDot: { width: 7, height: 7, borderRadius: 4, backgroundColor: '#2f9e44' },
  sep: { width: 1, height: 20, backgroundColor: C.line, alignSelf: 'center' },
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
