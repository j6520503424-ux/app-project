import { Image, StyleSheet, Text, View } from 'react-native';

import { industryOf } from '../biz/industries';
import { hoursSummary, openState, priceText, type ShopProfile } from '../biz/profile';
import { ratingText, reviewSummary, visibleReviews, type Review } from '../biz/reviews';
import type { Shop } from '../biz/types';
import { C } from './theme';

/**
 * 손님에게 보이는 가게 화면. 사장님 앱의 미리보기와 손님 앱이 같이 쓴다.
 * compact: 미리보기용으로 가격표 4개·사진 4장까지만.
 */
export function ShopView({ shop, profile, reviews = 0, reviewList, compact }: { shop: Shop; profile: ShopProfile; reviews?: number; reviewList?: Review[]; compact?: boolean }) {
  const sum = reviewList ? reviewSummary(reviewList) : null;
  const recent = reviewList ? visibleReviews(reviewList).sort((a, b) => b.createdAt.localeCompare(a.createdAt)).slice(0, 3) : [];
  const count = sum ? sum.count : reviews;
  const ind = industryOf(shop.industry);
  const st = openState(profile.hours);
  const menu = compact ? profile.menu.slice(0, 4) : profile.menu;
  const gallery = compact ? profile.gallery.slice(0, 4) : profile.gallery;
  return (
    <View style={s.wrap}>
      <View style={s.cover}>
        {profile.coverUri ? (
          <Image source={{ uri: profile.coverUri }} style={s.coverImg} accessibilityLabel="가게 대표 사진" />
        ) : (
          <Text style={s.coverEmpty}>대표 사진 자리</Text>
        )}
      </View>
      <View style={s.body}>
        <View style={s.logoRow}>
          <View style={s.logo}>
            {profile.logoUri ? (
              <Image source={{ uri: profile.logoUri }} style={s.logoImg} accessibilityLabel="가게 로고" />
            ) : (
              <Text style={s.logoT}>{shop.name.slice(0, 1)}</Text>
            )}
          </View>
        </View>
        <Text style={s.name}>{shop.name}</Text>
        <Text style={s.meta}>
          {ind.name} · {shop.address}
        </Text>
        <View style={s.line}>
          <View style={[s.dot, { backgroundColor: st.open ? '#2f9e44' : '#adb5bd' }]} />
          <Text style={[s.state, st.open && s.stateOn]}>{st.text}</Text>
          {sum && sum.count ? <Text style={s.meta}> · <Text style={s.star}>★</Text> {ratingText(sum.avg)} (맡김 후기 {sum.count})</Text> : count > 0 ? <Text style={s.meta}> · 맡김 후기 {count}개</Text> : null}
        </View>
        {profile.tags.length ? (
          <View style={s.tags}>
            {profile.tags.map((t) => (
              <Text key={t} style={s.tag}>
                {t}
              </Text>
            ))}
          </View>
        ) : null}
        {profile.notice.trim() ? <Text style={s.notice}>📢 {profile.notice}</Text> : null}
        {profile.intro.trim() ? <Text style={s.intro}>{profile.intro}</Text> : null}

        <View style={s.trust}>
          <Text style={s.trustT}>맡김으로 맡기면</Text>
          <Text style={s.trustB}>· 맡길 때 {ind.checks[0]} 사진을 바로 보내 드려요</Text>
          <Text style={s.trustB}>· {ind.stages[2]} · {ind.stages[3]} 알림이 와요</Text>
          <Text style={s.trustB}>· 추가금은 손님이 동의해야만 붙어요</Text>
        </View>

        {menu.length ? (
          <View style={s.sec}>
            <Text style={s.secT}>가격표</Text>
            {menu.map((m) => (
              <View key={m.id} style={s.menu}>
                <View style={{ flex: 1, gap: 2 }}>
                  <Text style={s.menuN}>{m.name}</Text>
                  {m.note || m.minutes ? (
                    <Text style={s.menuS}>{[m.minutes ? `약 ${m.minutes >= 60 ? `${Math.floor(m.minutes / 60)}시간${m.minutes % 60 ? ` ${m.minutes % 60}분` : ''}` : `${m.minutes}분`}` : '', m.note].filter(Boolean).join(' · ')}</Text>
                  ) : null}
                </View>
                <Text style={s.menuP}>{priceText(m)}</Text>
              </View>
            ))}
            {compact && profile.menu.length > menu.length ? <Text style={s.more}>가격표 {profile.menu.length - menu.length}개 더 있어요</Text> : null}
          </View>
        ) : null}

        {gallery.length ? (
          <View style={s.sec}>
            <Text style={s.secT}>작업 사진</Text>
            <View style={s.gal}>
              {gallery.map((g) => (
                <Image key={g.id} source={{ uri: g.uri }} style={s.galImg} accessibilityLabel={g.caption || '작업 사진'} />
              ))}
            </View>
          </View>
        ) : null}

        {recent.length ? (
          <View style={s.sec}>
            <Text style={s.secT}>후기 {sum?.count}</Text>
            {recent.map((r) => (
              <View key={r.id} style={s.rv}>
                <Text style={s.rvTop}>
                  <Text style={s.star}>{'★'.repeat(r.rating)}</Text>
                  <Text style={s.rvOff}>{'★'.repeat(5 - r.rating)}</Text>
                  {'  '}
                  {r.service}
                  {r.points ? <Text style={s.rvPt}>  · 포인트 지급 후기</Text> : null}
                </Text>
                {r.text ? (
                  <Text style={s.rvT} numberOfLines={3}>
                    {r.text}
                  </Text>
                ) : null}
                {r.reply ? (
                  <View style={s.rvReply}>
                    <Text style={s.rvReplyH}>사장님 답글</Text>
                    <Text style={s.rvReplyT} numberOfLines={2}>
                      {r.reply.text}
                    </Text>
                  </View>
                ) : null}
              </View>
            ))}
          </View>
        ) : null}

        <View style={s.sec}>
          <Text style={s.secT}>영업시간</Text>
          {hoursSummary(profile.hours).map((h) => (
            <Text key={h} style={s.hours}>
              {h}
            </Text>
          ))}
          {profile.booking?.breakFrom ? (
            <Text style={s.hours}>
              쉬는 시간 매일 {profile.booking.breakFrom}~{profile.booking.breakTo}
            </Text>
          ) : null}
        </View>
      </View>
    </View>
  );
}

const s = StyleSheet.create({
  wrap: { borderRadius: 18, borderWidth: 1, borderColor: C.line, overflow: 'hidden', backgroundColor: C.bg },
  cover: { height: 150, backgroundColor: '#eceef2', alignItems: 'center', justifyContent: 'center' },
  coverImg: { width: '100%', height: '100%' },
  coverEmpty: { fontSize: 13, color: C.mut },
  body: { paddingHorizontal: 16, paddingBottom: 16, gap: 6 },
  logoRow: { marginTop: -30 },
  logo: { width: 60, height: 60, borderRadius: 30, borderWidth: 3, borderColor: C.bg, backgroundColor: C.ink, alignItems: 'center', justifyContent: 'center', overflow: 'hidden' },
  logoImg: { width: '100%', height: '100%' },
  logoT: { color: '#fff', fontSize: 22, fontWeight: '800' },
  name: { fontSize: 21, fontWeight: '800', color: C.ink, letterSpacing: -0.4 },
  meta: { fontSize: 13, color: C.mut },
  line: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  dot: { width: 8, height: 8, borderRadius: 4 },
  state: { fontSize: 13, fontWeight: '600', color: C.mut },
  stateOn: { color: '#2b8a3e' },
  tags: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 4 },
  tag: { fontSize: 12, fontWeight: '600', color: C.ink, backgroundColor: C.soft, borderRadius: 99, paddingHorizontal: 10, paddingVertical: 5, overflow: 'hidden' },
  notice: { fontSize: 13, color: C.accText, backgroundColor: C.accSoft, borderRadius: 10, padding: 10, marginTop: 4, overflow: 'hidden' },
  intro: { fontSize: 14, color: C.ink, lineHeight: 21, marginTop: 4 },
  trust: { backgroundColor: C.soft, borderRadius: 12, padding: 12, gap: 3, marginTop: 6 },
  trustT: { fontSize: 13, fontWeight: '700', color: C.ink, marginBottom: 2 },
  trustB: { fontSize: 13, color: C.mut, lineHeight: 19 },
  sec: { marginTop: 12, gap: 8 },
  secT: { fontSize: 16, fontWeight: '800', color: C.ink },
  menu: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 8, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: C.line },
  menuN: { fontSize: 15, fontWeight: '600', color: C.ink },
  menuS: { fontSize: 12, color: C.mut },
  menuP: { fontSize: 15, fontWeight: '700', color: C.ink },
  more: { fontSize: 13, color: C.mut },
  star: { color: '#f59f00' },
  rv: { gap: 4, paddingVertical: 8, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: C.line },
  rvTop: { fontSize: 13, fontWeight: '700', color: C.ink },
  rvOff: { color: '#d0d2d7' },
  rvPt: { fontSize: 11, fontWeight: '500', color: C.mut },
  rvT: { fontSize: 14, color: C.ink, lineHeight: 20 },
  rvReply: { backgroundColor: C.soft, borderRadius: 10, padding: 10, gap: 2 },
  rvReplyH: { fontSize: 12, fontWeight: '700', color: C.mut },
  rvReplyT: { fontSize: 13, color: C.ink, lineHeight: 18 },
  gal: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  galImg: { width: '48.5%', aspectRatio: 1, borderRadius: 10, backgroundColor: C.soft },
  hours: { fontSize: 14, color: C.ink },
});
