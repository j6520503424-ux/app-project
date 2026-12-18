import Ionicons from '@expo/vector-icons/Ionicons';
import { bookableSoon, byRecommend, colors as C, INDUSTRIES, industryOf, kmTo, openState, REC_RULES, regionOf, reviewSummary, Screen, useMarket, withDefaults, type IndustryId, type LatLng, type MarketShop } from '@matgim/core';
import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Image, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';

import { hereOf, RADII, setRadius, turnOff, turnOn, useHere } from '@/features/here';
import { notify } from '@/features/notify';
import { Empty, IND_ICON, minPrice, ShopRow } from '@/features/parts';

const POPULAR: IndustryId[] = ['carwash', 'pet', 'wash', 'phone', 'car', 'shoe', 'clean', 'aircon', 'pc', 'bag', 'move'];

/** 가게 찾기: 검색어 · 업종 동그라미 · 지역 → 가게 가로 카드 */
export default function Find() {
  const p = useLocalSearchParams<{ ind?: IndustryId }>();
  const { me, shops, region, searches, addSearch, clearSearches, recent, shopOf, refresh } = useMarket();
  const H = useHere();
  const here = hereOf(H);
  const [sortPick, setSort] = useState<SortKey>('rec');
  // '가까운 순'은 위치를 켰을 때만
  const sort: SortKey = sortPick === 'near' && !here ? 'rec' : sortPick;
  const [openOnly, setOpenOnly] = useState(false);
  const [todayOnly, setTodayOnly] = useState(false);
  const [finding, setFinding] = useState(false);
  const near = async () => {
    if (H.on) return turnOff();
    setFinding(true);
    const msg = await turnOn();
    setFinding(false);
    if (msg) notify(msg);
    else setSort('near');
  };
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
  const picked = shops
    // 내 주변을 켜면 지역 대신 거리로 고른다
    .filter((m) => (here ? !H.radius || (kmTo(here, m) ?? Infinity) <= H.radius : region === '전국' || regionOf(m.shop.address) === region))
    .filter((m) => (ind ? m.shop.industry === ind : true))
    .filter((m) => {
      if (!key) return true;
      const prof = withDefaults(m.shop.profile);
      return [m.shop.name, m.shop.address, industryOf(m.shop.industry).name, ...prof.menu.map((x) => x.name), ...prof.tags].join(' ').includes(key);
    })
    .filter((m) => !openOnly || openState(withDefaults(m.shop.profile).hours).open)
    .filter((m) => !todayOnly || bookableSoon(m));
  const list = sortShops(picked, sort, here, me, shops);
  const seenShops = recent.map((id) => shopOf(id)).filter((m) => !!m).slice(0, 8);

  return (
    <Screen onRefresh={refresh} tabs>
      <View style={s.head}>
        <Text style={s.h} accessibilityRole="header">
          가게 찾기
        </Text>
        <Pressable onPress={() => router.push('/region')} style={s.region} accessibilityRole="button" accessibilityLabel={`지역 ${here ? '내 주변' : region} 바꾸기`}>
          <Ionicons name={here ? 'navigate' : 'location'} size={16} color={C.accText} />
          <Text style={s.regionT}>{here ? '내 주변' : region}</Text>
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
        <Pressable onPress={() => void near()} style={[s.sort, H.on && s.nearOn]} accessibilityRole="switch" accessibilityState={{ checked: H.on, busy: finding }} accessibilityLabel="내 주변 가게만">
          <Ionicons name={H.on ? 'navigate' : 'navigate-outline'} size={14} color={H.on ? '#fff' : C.accText} />
          <Text style={[s.sortT, H.on && s.sortTOn]}>{finding || H.status === 'finding' ? '위치 찾는 중…' : '내 주변'}</Text>
        </Pressable>
        <Pressable onPress={() => setOpenOnly(!openOnly)} style={[s.sort, openOnly && s.sortOn]} accessibilityRole="switch" accessibilityState={{ checked: openOnly }}>
          <View style={[s.openDot, openOnly && { backgroundColor: '#fff' }]} />
          <Text style={[s.sortT, openOnly && s.sortTOn]}>영업 중만</Text>
        </Pressable>
        <Pressable onPress={() => setTodayOnly(!todayOnly)} style={[s.sort, todayOnly && s.sortOn]} accessibilityRole="switch" accessibilityState={{ checked: todayOnly }}>
          <Ionicons name="calendar-outline" size={13} color={todayOnly ? '#fff' : C.ink} />
          <Text style={[s.sortT, todayOnly && s.sortTOn]}>오늘 예약 가능</Text>
        </Pressable>
      </ScrollView>
      {H.on ? (
        <ScrollView horizontal showsHorizontalScrollIndicator={false} style={s.bleed} contentContainerStyle={[s.bleedIn, { gap: 6 }]}>
          <Text style={s.radiusK}>{here ? '거리' : H.status === 'error' ? '위치를 못 찾았어요' : '위치 찾는 중'}</Text>
          {RADII.map((r) => {
            const on = H.radius === r;
            return (
              <Pressable key={r} onPress={() => setRadius(r)} style={[s.radius, on && s.radiusOn]} accessibilityRole="radio" accessibilityState={{ checked: on }}>
                <Text style={[s.radiusT, on && s.radiusTOn]}>{r ? `${r}km` : '전체'}</Text>
              </Pressable>
            );
          })}
        </ScrollView>
      ) : null}
      <ScrollView horizontal showsHorizontalScrollIndicator={false} style={s.bleed} contentContainerStyle={[s.bleedIn, { gap: 6 }]}>
        {SORT_KEYS.filter((k) => k !== 'near' || here).map((k) => (
          <Pressable key={k} onPress={() => setSort(k)} style={[s.sort, sort === k && s.sortOn]} accessibilityRole="radio" accessibilityState={{ checked: sort === k }}>
            <Text style={[s.sortT, sort === k && s.sortTOn]}>{SORT_LABEL[k]}</Text>
          </Pressable>
        ))}
      </ScrollView>
      {sort === 'rec' ? (
        <Pressable onPress={() => notify('추천순은 이렇게 정해요', REC_RULES.map((r) => `· ${r}`).join('\n'))} hitSlop={6} accessibilityRole="button" style={s.why}>
          <Ionicons name="information-circle-outline" size={14} color={C.mut} />
          <Text style={s.whyT}>추천순은 이렇게 정해요</Text>
        </Pressable>
      ) : null}
      {list.length ? (
        <View style={{ gap: 10 }}>
          {list.map((m) => (
            <ShopRow key={m.shop.id} m={m} km={kmTo(here, m)} />
          ))}
        </View>
      ) : (
        <Empty
          icon="storefront-outline"
          title="찾는 가게가 없어요"
          sub={
            here && H.radius
              ? `내 주변 ${H.radius}km 안에는 아직 없어요. 거리를 넓혀 보세요.`
              : !here && region !== '전국'
                ? `${region}에는 아직 이 업종 가게가 없어요. 지역을 '전국'으로 바꿔 보세요.`
                : '다른 말로 찾아보세요.'
          }
        />
      )}
    </Screen>
  );
}

type SortKey = 'rec' | 'near' | 'review' | 'star' | 'price' | 'new';
const SORT_KEYS: SortKey[] = ['rec', 'near', 'review', 'star', 'price', 'new'];
const SORT_LABEL: Record<SortKey, string> = { rec: '추천순', near: '가까운 순', review: '후기 많은 순', star: '별점 높은 순', price: '가격 낮은 순', new: '새로 연 가게' };
/** 별점 순은 후기가 이만큼은 있어야 (후기 1개 5점이 1등 하지 않게) */
const STAR_MIN = 3;

/** 정렬. 같은 값이면 추천순 순서를 따른다 */
function sortShops(list: MarketShop[], sort: SortKey, here: LatLng | undefined, seed: string, all: MarketShop[]) {
  const rec = byRecommend(list, { here, seed }, all);
  if (sort === 'rec') return rec;
  const at = new Map(rec.map((m, i) => [m.shop.id, i]));
  const tie = (a: MarketShop, b: MarketShop) => at.get(a.shop.id)! - at.get(b.shop.id)!;
  const sum = new Map(list.map((m) => [m.shop.id, reviewSummary(m.reviews)]));
  const cnt = (m: MarketShop) => sum.get(m.shop.id)!.count;
  const star = (m: MarketShop) => (cnt(m) >= STAR_MIN ? sum.get(m.shop.id)!.avg : 0);
  const km = (m: MarketShop) => kmTo(here, m) ?? Infinity;
  const fn: Record<Exclude<SortKey, 'rec'>, (a: MarketShop, b: MarketShop) => number> = {
    near: (a, b) => km(a) - km(b) || tie(a, b),
    review: (a, b) => cnt(b) - cnt(a) || tie(a, b),
    star: (a, b) => star(b) - star(a) || cnt(b) - cnt(a) || tie(a, b),
    price: (a, b) => (minPrice(a) || 1e12) - (minPrice(b) || 1e12) || tie(a, b),
    new: (a, b) => b.shop.createdAt.localeCompare(a.shop.createdAt) || tie(a, b),
  };
  return [...list].sort(fn[sort]);
}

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
  nearOn: { backgroundColor: C.acc, borderColor: C.acc },
  radiusK: { fontSize: 12, color: C.mut, alignSelf: 'center', marginRight: 2 },
  radius: { height: 28, paddingHorizontal: 11, borderRadius: 99, backgroundColor: C.soft, justifyContent: 'center' },
  radiusOn: { backgroundColor: C.accSoft },
  radiusT: { fontSize: 12, fontWeight: '600', color: C.ink },
  radiusTOn: { color: C.accText, fontWeight: '800' },
  why: { flexDirection: 'row', alignItems: 'center', gap: 4, alignSelf: 'flex-start', marginTop: -2 },
  whyT: { fontSize: 12, color: C.mut },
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
