import Ionicons from '@expo/vector-icons/Ionicons';
import {
  colors as C, distText, etaOf, headline, industryOf, openState, pendingExtra, ratingText, reviewSummary, totalOf, useMarket, withDefaults, won,
  type IndustryId, type Job, type MarketShop,
} from '@matgim/core';
import { LinearGradient } from 'expo-linear-gradient';
import { router } from 'expo-router';
import type { ReactNode } from 'react';
import { Image, Pressable, StyleSheet, Text, View, type ViewStyle } from 'react-native';

export type Icon = keyof typeof Ionicons.glyphMap;

/** 업종 아이콘 */
export const IND_ICON: Record<IndustryId, Icon> = {
  pet: 'paw', pethotel: 'bed',
  car: 'construct', carwash: 'water', body: 'color-palette', tint: 'sunny', moto: 'speedometer', bike: 'bicycle',
  wash: 'shirt', shoe: 'footsteps', bag: 'bag-handle', watch: 'watch', glasses: 'glasses',
  phone: 'phone-portrait', pc: 'laptop', fix: 'hardware-chip', inst: 'musical-notes',
  home: 'hammer', clean: 'sparkles', aircon: 'snow', plumb: 'build', furniture: 'cube', move: 'car',
};

/** "수원시 팔달구" — 주소에서 시·구만 */
export const area = (address: string) => address.split(/\s+/).slice(0, 3).filter((w) => !/\d/.test(w)).slice(0, 3).join(' ');

/** 영업 중 먼저, 그다음 후기 많은 순 */
export const rank = (a: MarketShop, b: MarketShop) =>
  Number(openState(withDefaults(b.shop.profile).hours).open) - Number(openState(withDefaults(a.shop.profile).hours).open) ||
  reviewSummary(b.reviews).count - reviewSummary(a.reviews).count;

export const minPrice = (m: MarketShop) => {
  const ps = withDefaults(m.shop.profile).menu.map((x) => x.price).filter((p) => p > 0);
  return ps.length ? Math.min(...ps) : 0;
};

/** 가게 목록 한 칸: 대표 사진 · 이름 · 동네 · 영업 상태 · 후기 · 최저가 */
export function ShopCard({ m, style }: { m: MarketShop; style?: ViewStyle }) {
  const p = withDefaults(m.shop.profile);
  const ind = industryOf(m.shop.industry);
  const sum = reviewSummary(m.reviews);
  const st = openState(p.hours);
  const low = minPrice(m);
  return (
    <Pressable
      onPress={() => router.push({ pathname: '/shop/[id]', params: { id: m.shop.id } })}
      style={({ pressed }) => [s.card, style, pressed && { opacity: 0.9 }]}
      accessibilityRole="button"
      accessibilityLabel={`${m.shop.name} ${ind.name} ${area(m.shop.address)}`}>
      <View style={s.cover}>
        {p.coverUri ? <Image source={{ uri: p.coverUri }} style={s.coverImg} accessibilityIgnoresInvertColors /> : null}
        <View style={s.indTag}>
          <Ionicons name={IND_ICON[ind.id]} size={12} color="#fff" />
          <Text style={s.indTagT}>{ind.name}</Text>
        </View>
      </View>
      <View style={s.cardBody}>
        <Text style={s.name} numberOfLines={1}>
          {m.shop.name}
        </Text>
        <Text style={s.meta} numberOfLines={1}>
          {area(m.shop.address)}
        </Text>
        <View style={s.line}>
          <View style={[s.dot, { backgroundColor: st.open ? '#2f9e44' : '#adb5bd' }]} />
          <Text style={[s.state, st.open && { color: '#2b8a3e' }]} numberOfLines={1}>
            {st.open ? '영업 중' : st.text}
          </Text>
          {sum.count ? (
            <Text style={s.meta}>
              {'  '}
              <Text style={s.star}>★</Text> {ratingText(sum.avg)} ({sum.count})
            </Text>
          ) : null}
        </View>
        {low ? <Text style={s.price}>{won(low)}부터</Text> : <Text style={s.price}>무료 견적</Text>}
      </View>
    </Pressable>
  );
}

/** 가게 찾기 목록: 왼쪽 사진, 오른쪽 이름 · 후기 · 맡김 보호 · 가격 */
export function ShopRow({ m, km }: { m: MarketShop; km?: number }) {
  const liked = useMarket().likes.includes(m.shop.id);
  const p = withDefaults(m.shop.profile);
  const ind = industryOf(m.shop.industry);
  const sum = reviewSummary(m.reviews);
  const st = openState(p.hours);
  const low = minPrice(m);
  return (
    <Pressable
      onPress={() => router.push({ pathname: '/shop/[id]', params: { id: m.shop.id } })}
      style={({ pressed }) => [s.row, pressed && { opacity: 0.9 }]}
      accessibilityRole="button"
      accessibilityLabel={`${m.shop.name} ${ind.name} ${km !== undefined ? distText(km) + ' ' : ''}${area(m.shop.address)}`}>
      <View style={s.rowImgWrap}>
        {p.coverUri ? <Image source={{ uri: p.coverUri }} style={s.coverImg} accessibilityIgnoresInvertColors /> : null}
        <View style={s.indTag}>
          <Ionicons name={IND_ICON[ind.id]} size={11} color="#fff" />
          <Text style={s.indTagT}>{ind.name.split('·')[0]}</Text>
        </View>
      </View>
      <View style={s.rowBody}>
        <View style={s.line}>
          <Text style={[s.name, { flexShrink: 1 }]} numberOfLines={1}>
            {m.shop.name}
          </Text>
          {liked ? <Ionicons name="heart" size={14} color="#e03131" accessibilityLabel="찜한 가게" /> : null}
        </View>
        <View style={s.line}>
          {sum.count ? (
            <Text style={s.rowMeta}>
              <Text style={s.star}>★</Text>
              {ratingText(sum.avg)} · 후기 {sum.count}
              {'  '}
            </Text>
          ) : null}
          <View style={[s.dot, { backgroundColor: st.open ? '#2f9e44' : '#adb5bd' }]} />
          <Text style={[s.state, st.open && { color: '#2b8a3e' }]} numberOfLines={1}>
            {st.open ? '영업 중' : st.text}
          </Text>
        </View>
        <Text style={s.rowMeta} numberOfLines={1}>
          {km !== undefined ? <Text style={s.km}>{distText(km)} · </Text> : null}
          {area(m.shop.address)}
        </Text>
        <View style={s.badge}>
          <Ionicons name="camera" size={11} color={C.mut} />
          <Text style={s.badgeT}>맡길 때 사진 · 추가금 동의제</Text>
        </View>
        <Text style={s.rowPrice}>{low ? `${won(low)}부터` : '무료 견적'}</Text>
      </View>
    </Pressable>
  );
}

/** 홈 맡긴 일 카드: 사진 위에 지금 단계 · 끝나는 시간 · 답할 것 */
export function JobPhotoCard({ j, m, width }: { j: Job; m: MarketShop; width: number }) {
  const ind = industryOf(m.shop.industry);
  const h = headline(j, ind.stages);
  const x = pendingExtra(j);
  const eta = etaOf(j, withDefaults(m.shop.profile));
  const photo = (j.stage >= 3 ? j.photos.find((p) => p.kind === 'after') : undefined)?.uri ?? j.photos.find((p) => p.kind === 'before')?.uri ?? withDefaults(m.shop.profile).coverUri;
  const ask = x ? '답해 주세요' : j.stage === 3 ? '결제해 주세요' : null;
  return (
    <Pressable
      onPress={() => router.push({ pathname: '/job/[id]', params: { id: j.id } })}
      style={({ pressed }) => [s.pc, { width }, pressed && { opacity: 0.92 }]}
      accessibilityRole="button"
      accessibilityLabel={`${m.shop.name} ${j.item} ${h.text}${ask ? ` ${ask}` : ''}`}>
      {photo ? <Image source={{ uri: photo }} style={s.coverImg} accessibilityIgnoresInvertColors /> : null}
      <LinearGradient colors={['rgba(0,0,0,0)', 'rgba(0,0,0,0.15)', 'rgba(0,0,0,0.72)']} locations={[0.3, 0.55, 1]} style={s.pcShade} />
      {ask ? (
        <View style={[s.pcAsk, j.stage === 3 && !x && { backgroundColor: '#2b8a3e' }]}>
          <Text style={s.pcAskT}>{ask}</Text>
        </View>
      ) : null}
      <View style={s.pcBody}>
        <Text style={s.pcShop} numberOfLines={1}>
          {m.shop.name} · {j.item}
        </Text>
        <Text style={s.pcH} numberOfLines={1}>
          {h.text}
        </Text>
        <View style={s.pcFoot}>
          <View style={s.pcDots}>
            {ind.stages.map((_, i) => (
              <View key={i} style={[s.pcDot, i <= j.stage && s.pcDotOn, i === j.stage && s.pcDotNow]} />
            ))}
          </View>
          {x ? (
            <Text style={s.pcEta} numberOfLines={1}>
              {x.title} +{won(x.amount)}
            </Text>
          ) : j.stage === 3 ? (
            <Text style={s.pcEta}>{won(totalOf(j))}</Text>
          ) : eta ? (
            <Text style={s.pcEta}>
              <Ionicons name="time-outline" size={12} color="#fff" /> {eta} 끝나요
            </Text>
          ) : null}
        </View>
      </View>
    </Pressable>
  );
}

/** 단계 5칸: 예약 · 입고 · 세차 중 · 세차 완료 · 출고 */
export function StageTrack({ stage, names, big }: { stage: number; names: readonly string[]; big?: boolean }) {
  return (
    <View style={s.track} accessibilityLabel={`${names.length}단계 중 ${stage + 1}번째 · ${names[Math.min(stage, 4)]}`}>
      {names.map((n, i) => {
        const done = i < stage || stage === 4;
        const now = i === stage && stage !== 4;
        return (
          <View key={i} style={s.step}>
            <View style={s.stepRow}>
              <View style={[s.bar, i === 0 && s.hide, (done || now) && s.barOn]} />
              <View style={[s.circle, big && s.circleBig, done && s.cDone, now && s.cNow, now && big && s.cNowBig]}>
                {done ? <Ionicons name="checkmark" size={big ? 14 : 10} color="#fff" /> : now && big ? <View style={s.nowDot} /> : null}
              </View>
              <View style={[s.bar, i === names.length - 1 && s.hide, done && s.barOn]} />
            </View>
            <Text style={[s.stepT, (done || now) && s.stepOn, now && s.stepNow, big && { fontSize: 12 }]} numberOfLines={1}>
              {n}
            </Text>
          </View>
        );
      })}
    </View>
  );
}

/** 진행 중인 일 카드 (홈·맡긴 일) */
export function JobCard({ j, m }: { j: Job; m: MarketShop }) {
  const ind = industryOf(m.shop.industry);
  const h = headline(j, ind.stages);
  const x = pendingExtra(j);
  const eta = etaOf(j, withDefaults(m.shop.profile));
  const thumb = j.photos.find((p) => p.kind === 'before')?.uri ?? withDefaults(m.shop.profile).coverUri;
  return (
    <Pressable
      onPress={() => router.push({ pathname: '/job/[id]', params: { id: j.id } })}
      style={({ pressed }) => [s.job, (x || j.stage === 3) && s.jobAct, pressed && { opacity: 0.9 }]}
      accessibilityRole="button"
      accessibilityLabel={`${m.shop.name} ${j.item} ${h.text}`}>
      <View style={s.jobTop}>
        {thumb ? <Image source={{ uri: thumb }} style={s.jobThumb} accessibilityIgnoresInvertColors /> : <View style={s.jobThumb} />}
        <View style={{ flex: 1, gap: 2, minWidth: 0 }}>
          <Text style={s.jobShop} numberOfLines={1}>
            {m.shop.name}
          </Text>
          <Text style={s.jobItem} numberOfLines={1}>
            {j.item} · {j.service}
          </Text>
        </View>
        <Ionicons name="chevron-forward" size={18} color="#b4b6bc" />
      </View>
      <Text style={[s.jobH, h.tone === 'warn' && { color: '#b35c00' }, h.tone === 'ok' && { color: '#2b8a3e' }]}>{h.text}</Text>
      <StageTrack stage={j.stage} names={ind.stages} />
      {x ? (
        <View style={s.ask}>
          <Ionicons name="alert-circle" size={16} color="#b35c00" />
          <Text style={s.askT} numberOfLines={1}>
            {x.title} +{won(x.amount)} · 답해 주세요
          </Text>
        </View>
      ) : j.stage === 3 ? (
        <View style={[s.ask, { backgroundColor: '#ebfbee' }]}>
          <Ionicons name="card" size={16} color="#2b8a3e" />
          <Text style={[s.askT, { color: '#2b8a3e' }]}>결제할 금액 {won(totalOf(j))}</Text>
        </View>
      ) : eta ? (
        <Text style={s.eta}>
          <Ionicons name="time-outline" size={13} color={C.mut} /> {eta} 끝나요
        </Text>
      ) : null}
    </Pressable>
  );
}

export function SecHead({ title, more, onMore }: { title: string; more?: string; onMore?: () => void }) {
  return (
    <View style={s.secHead}>
      <Text style={s.secT} accessibilityRole="header">
        {title}
      </Text>
      {more && onMore ? (
        <Pressable onPress={onMore} hitSlop={8} accessibilityRole="link">
          <Text style={s.secMore}>{more} ›</Text>
        </Pressable>
      ) : null}
    </View>
  );
}

export function Empty({ icon, title, sub, children }: { icon: Icon; title: string; sub?: string; children?: ReactNode }) {
  return (
    <View style={s.empty}>
      <Ionicons name={icon} size={34} color="#c4c6cc" />
      <Text style={s.emptyT}>{title}</Text>
      {sub ? <Text style={s.emptyS}>{sub}</Text> : null}
      {children}
    </View>
  );
}

/** 두세 칸 나눔 버튼 (진행 중 / 끝난 일) */
export function Segment<T extends string>({ items, value, onChange }: { items: { value: T; label: string }[]; value: T; onChange: (v: T) => void }) {
  return (
    <View style={s.seg} accessibilityRole="tablist">
      {items.map((it) => {
        const on = it.value === value;
        return (
          <Pressable key={it.value} onPress={() => onChange(it.value)} style={[s.segB, on && s.segOn]} accessibilityRole="tab" accessibilityState={{ selected: on }}>
            <Text style={[s.segT, on && s.segTOn]}>{it.label}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

export function Stars({ n, size = 14 }: { n: number; size?: number }) {
  return (
    <Text style={{ fontSize: size, letterSpacing: 1 }} accessibilityLabel={`별 ${n}개`}>
      <Text style={{ color: '#f59f00' }}>{'★'.repeat(n)}</Text>
      <Text style={{ color: '#dcdde1' }}>{'★'.repeat(5 - n)}</Text>
    </Text>
  );
}

const s = StyleSheet.create({
  km: { color: C.accText, fontWeight: '700' },
  row: { flexDirection: 'row', gap: 12, backgroundColor: '#fff', borderRadius: 18, padding: 10, borderWidth: 1, borderColor: C.line },
  rowImgWrap: { width: 124, height: 112, borderRadius: 12, overflow: 'hidden', backgroundColor: '#eceef2' },
  rowBody: { flex: 1, minWidth: 0, gap: 3, justifyContent: 'center' },
  rowMeta: { fontSize: 12, color: C.mut },
  rowPrice: { fontSize: 16, fontWeight: '800', color: C.accText, marginTop: 2 },
  badge: { flexDirection: 'row', alignSelf: 'flex-start', alignItems: 'center', gap: 4, backgroundColor: C.soft, borderRadius: 6, paddingHorizontal: 6, paddingVertical: 3 },
  badgeT: { fontSize: 11, color: C.mut, fontWeight: '600' },
  pc: { height: 236, borderRadius: 20, overflow: 'hidden', backgroundColor: '#2b2d33' },
  pcShade: { position: 'absolute', left: 0, right: 0, top: 0, bottom: 0 },
  pcAsk: { position: 'absolute', top: 12, right: 12, backgroundColor: C.acc, borderRadius: 99, paddingHorizontal: 10, paddingVertical: 5 },
  pcAskT: { color: '#fff', fontSize: 12, fontWeight: '800' },
  pcBody: { position: 'absolute', left: 16, right: 16, bottom: 14, gap: 2 },
  pcShop: { color: 'rgba(255,255,255,0.85)', fontSize: 13, fontWeight: '600' },
  pcH: { color: '#fff', fontSize: 22, fontWeight: '800', letterSpacing: -0.4 },
  pcFoot: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8, marginTop: 6 },
  pcDots: { flexDirection: 'row', gap: 4 },
  pcDot: { width: 6, height: 6, borderRadius: 3, backgroundColor: 'rgba(255,255,255,0.4)' },
  pcDotOn: { backgroundColor: '#fff' },
  pcDotNow: { width: 16, backgroundColor: C.acc },
  pcEta: { flexShrink: 1, color: '#fff', fontSize: 12, fontWeight: '700' },
  seg: { flexDirection: 'row', backgroundColor: C.soft, borderRadius: 12, padding: 4, gap: 4 },
  segB: { flex: 1, minHeight: 38, borderRadius: 9, alignItems: 'center', justifyContent: 'center' },
  segOn: { backgroundColor: '#fff', shadowColor: '#000', shadowOpacity: 0.08, shadowRadius: 4, shadowOffset: { width: 0, height: 1 }, elevation: 1 },
  segT: { fontSize: 14, fontWeight: '600', color: C.mut },
  segTOn: { color: C.ink, fontWeight: '800' },
  card: { borderRadius: 16, borderWidth: 1, borderColor: C.line, overflow: 'hidden', backgroundColor: '#fff' },
  cover: { height: 120, backgroundColor: '#eceef2' },
  coverImg: { width: '100%', height: '100%' },
  indTag: { position: 'absolute', left: 8, top: 8, flexDirection: 'row', alignItems: 'center', gap: 4, backgroundColor: 'rgba(23,24,28,.72)', borderRadius: 99, paddingHorizontal: 8, paddingVertical: 3 },
  indTagT: { color: '#fff', fontSize: 11, fontWeight: '700' },
  cardBody: { padding: 12, gap: 3 },
  name: { fontSize: 16, fontWeight: '800', color: C.ink },
  meta: { fontSize: 12, color: C.mut },
  line: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  dot: { width: 7, height: 7, borderRadius: 4 },
  state: { fontSize: 12, fontWeight: '600', color: C.mut },
  star: { color: '#f59f00' },
  price: { fontSize: 14, fontWeight: '800', color: C.ink, marginTop: 2 },

  track: { flexDirection: 'row', alignSelf: 'stretch' },
  step: { flex: 1, alignItems: 'center', gap: 4 },
  stepRow: { flexDirection: 'row', alignItems: 'center', alignSelf: 'stretch' },
  bar: { flex: 1, height: 2, backgroundColor: '#dcdde2' },
  barOn: { backgroundColor: C.acc },
  hide: { opacity: 0 },
  circle: { width: 14, height: 14, borderRadius: 7, borderWidth: 2, borderColor: '#c9cbd1', backgroundColor: '#fff', alignItems: 'center', justifyContent: 'center' },
  circleBig: { width: 22, height: 22, borderRadius: 11 },
  cDone: { backgroundColor: C.acc, borderColor: C.acc },
  cNow: { borderColor: C.acc, borderWidth: 4 },
  cNowBig: { width: 30, height: 30, borderRadius: 15, borderWidth: 3, backgroundColor: C.accSoft },
  nowDot: { width: 12, height: 12, borderRadius: 6, backgroundColor: C.acc },
  stepT: { fontSize: 11, color: '#9a9da5' },
  stepOn: { color: C.mut },
  stepNow: { color: C.accText, fontWeight: '800' },

  job: { backgroundColor: C.soft, borderRadius: 18, padding: 14, gap: 10 },
  jobAct: { backgroundColor: '#fff', borderWidth: 1.5, borderColor: '#ffc9a8' },
  jobTop: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  jobThumb: { width: 46, height: 46, borderRadius: 12, backgroundColor: '#e9e9ee' },
  jobShop: { fontSize: 15, fontWeight: '800', color: C.ink },
  jobItem: { fontSize: 13, color: C.mut },
  jobH: { fontSize: 20, fontWeight: '800', color: C.accText, letterSpacing: -0.4 },
  ask: { flexDirection: 'row', alignItems: 'center', gap: 6, backgroundColor: '#fff4e0', borderRadius: 10, paddingHorizontal: 10, paddingVertical: 8 },
  askT: { flex: 1, fontSize: 13, fontWeight: '700', color: '#b35c00' },
  eta: { fontSize: 13, color: C.mut, fontWeight: '600' },

  secHead: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 6 },
  secT: { fontSize: 18, fontWeight: '800', color: C.ink },
  secMore: { fontSize: 13, color: C.mut, fontWeight: '600' },
  empty: { alignItems: 'center', gap: 6, paddingVertical: 36 },
  emptyT: { fontSize: 16, fontWeight: '700', color: C.ink },
  emptyS: { fontSize: 13, color: C.mut, textAlign: 'center', lineHeight: 19 },
});
