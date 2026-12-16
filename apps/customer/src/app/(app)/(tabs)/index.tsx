import Ionicons from '@expo/vector-icons/Ionicons';
import {
  byTime, colors as C, commas, dateLabel, DemoBadge, industryOf, pendingExtra, regionOf, Screen, useAuth, useMarket,
  type IndustryId,
} from '@matgim/core';
import { router } from 'expo-router';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { IND_ICON, JobCard, rank, SecHead, ShopCard } from '@/features/parts';

const POPULAR: IndustryId[] = ['carwash', 'pet', 'wash', 'phone', 'car', 'shoe', 'clean', 'aircon', 'pc', 'bag', 'move'];

export default function Home() {
  const { shops, jobs, bookings, region, points, shopOf } = useMarket();
  const { auth } = useAuth();
  const active = jobs
    .filter((j) => j.stage < 4)
    .sort((a, b) => Number(!!pendingExtra(b) || b.stage === 3) - Number(!!pendingExtra(a) || a.stage === 3) || b.updatedAt.localeCompare(a.updatedAt));
  const next = bookings.filter((b) => b.status === 'confirmed' || b.status === 'proposed' || b.status === 'requested').sort(byTime)[0];
  const near = shops.filter((m) => region === '전국' || regionOf(m.shop.address) === region).sort(rank);
  const nextShop = next ? shopOf(next.shopId) : undefined;

  return (
    <Screen tabs>
      <View style={s.top}>
        <View style={s.logo}>
          <Text style={s.logoT}>맡</Text>
        </View>
        <Pressable onPress={() => router.push('/region')} style={s.region} accessibilityRole="button" accessibilityLabel={`지역 ${region} 바꾸기`}>
          <Ionicons name="location" size={16} color={C.accText} />
          <Text style={s.regionT}>{region}</Text>
          <Ionicons name="chevron-down" size={14} color={C.ink} />
        </Pressable>
        <View style={{ flex: 1 }} />
        <Pressable onPress={() => router.push('/points')} style={s.pts} accessibilityRole="button" accessibilityLabel={`포인트 ${points}원`}>
          <Text style={s.ptsP}>P</Text>
          <Text style={s.ptsT}>{commas(points)}</Text>
        </Pressable>
      </View>

      <Pressable onPress={() => router.push('/find')} style={s.search} accessibilityRole="search" accessibilityLabel="가게나 업종 찾기">
        <Ionicons name="search" size={18} color={C.mut} />
        <Text style={s.searchT}>무엇을 맡기세요? 세차, 세탁, 폰 수리…</Text>
      </Pressable>
      {auth.demo ? <DemoBadge text="시연 모드 · 실제 결제·알림은 없어요" /> : null}

      {active.length ? (
        <>
          <SecHead title={`맡긴 일 ${active.length}`} more="전체" onMore={() => router.navigate('/jobs')} />
          {active.slice(0, 2).map((j) => {
            const m = shopOf(j.shopId);
            return m ? <JobCard key={j.id} j={j} m={m} /> : null;
          })}
        </>
      ) : null}

      {next && nextShop ? (
        <Pressable onPress={() => router.push({ pathname: '/booking/[id]', params: { id: next.id } })} style={s.next} accessibilityRole="button">
          <View style={s.nextIco}>
            <Ionicons name="calendar" size={18} color={C.accText} />
          </View>
          <View style={{ flex: 1, minWidth: 0 }}>
            <Text style={s.nextK}>{next.status === 'confirmed' ? '다음 예약' : next.status === 'requested' ? '사장님 답 기다리는 예약' : '사장님이 시간을 바꾸자고 했어요'}</Text>
            <Text style={s.nextV} numberOfLines={1}>
              {dateLabel(next.date, true)} {next.time} · {nextShop.shop.name}
            </Text>
          </View>
          <Ionicons name="chevron-forward" size={18} color="#b4b6bc" />
        </Pressable>
      ) : null}

      <SecHead title="무엇을 맡기세요?" />
      <View style={s.grid}>
        {POPULAR.map((id) => (
          <Pressable key={id} onPress={() => router.push({ pathname: '/find', params: { ind: id } })} style={s.cat} accessibilityRole="button" accessibilityLabel={industryOf(id).name}>
            <View style={s.catIco}>
              <Ionicons name={IND_ICON[id]} size={22} color={C.ink} />
            </View>
            <Text style={s.catT} numberOfLines={1}>
              {industryOf(id).name.split('·')[0]}
            </Text>
          </Pressable>
        ))}
        <Pressable onPress={() => router.push('/find')} style={s.cat} accessibilityRole="button" accessibilityLabel="업종 전체">
          <View style={[s.catIco, { backgroundColor: C.accSoft }]}>
            <Ionicons name="apps" size={22} color={C.accText} />
          </View>
          <Text style={s.catT}>전체 23</Text>
        </Pressable>
      </View>

      <SecHead title={region === '전국' ? '맡김 가게' : `${region} 맡김 가게`} more="모두 보기" onMore={() => router.push('/find')} />
      <Text style={s.note}>맡길 때 사진 · 추가금은 동의해야만 · 끝나면 알림</Text>
      {near.length ? (
        <View style={s.shops}>
          {near.slice(0, 8).map((m) => (
            <ShopCard key={m.shop.id} m={m} style={s.shopCell} />
          ))}
        </View>
      ) : (
        <Pressable onPress={() => router.push('/region')} style={s.none} accessibilityRole="button">
          <Text style={s.noneT}>{region}에는 아직 맡김 가게가 없어요.</Text>
          <Text style={s.noneL}>다른 지역 보기 ›</Text>
        </Pressable>
      )}
    </Screen>
  );
}

const s = StyleSheet.create({
  top: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingTop: 4 },
  logo: { width: 32, height: 32, borderRadius: 10, backgroundColor: C.acc, alignItems: 'center', justifyContent: 'center' },
  logoT: { color: '#fff', fontWeight: '900', fontSize: 17 },
  region: { flexDirection: 'row', alignItems: 'center', gap: 4, paddingVertical: 6 },
  regionT: { fontSize: 18, fontWeight: '800', color: C.ink },
  pts: { flexDirection: 'row', alignItems: 'center', gap: 5, backgroundColor: C.soft, borderRadius: 99, paddingLeft: 4, paddingRight: 10, paddingVertical: 4 },
  ptsP: { width: 20, height: 20, borderRadius: 10, backgroundColor: C.acc, color: '#fff', fontSize: 12, fontWeight: '900', textAlign: 'center', lineHeight: 20, overflow: 'hidden' },
  ptsT: { fontSize: 14, fontWeight: '800', color: C.ink },
  search: { flexDirection: 'row', alignItems: 'center', gap: 8, backgroundColor: C.soft, borderRadius: 14, paddingHorizontal: 14, height: 48 },
  searchT: { fontSize: 15, color: '#8a8d95' },
  next: { flexDirection: 'row', alignItems: 'center', gap: 12, borderWidth: 1, borderColor: C.line, borderRadius: 16, padding: 12 },
  nextIco: { width: 38, height: 38, borderRadius: 12, backgroundColor: C.accSoft, alignItems: 'center', justifyContent: 'center' },
  nextK: { fontSize: 12, color: C.mut, fontWeight: '600' },
  nextV: { fontSize: 15, color: C.ink, fontWeight: '800' },
  grid: { flexDirection: 'row', flexWrap: 'wrap', rowGap: 14 },
  cat: { width: '25%', alignItems: 'center', gap: 6 },
  catIco: { width: 52, height: 52, borderRadius: 18, backgroundColor: C.soft, alignItems: 'center', justifyContent: 'center' },
  catT: { fontSize: 12, color: C.ink, fontWeight: '600' },
  note: { fontSize: 12, color: C.mut, marginTop: -8 },
  shops: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  shopCell: { width: '48.4%' },
  none: { backgroundColor: C.soft, borderRadius: 14, padding: 16, gap: 4 },
  noneT: { fontSize: 14, color: C.ink },
  noneL: { fontSize: 14, color: C.accText, fontWeight: '700' },
});
