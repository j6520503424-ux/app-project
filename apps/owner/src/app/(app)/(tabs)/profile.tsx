import Ionicons from '@expo/vector-icons/Ionicons';
import { colors as C, MAX, Note, profileScore, ratingText, reviewSummary, Screen, useAuth, useBiz, visibleReviews } from '@matgim/core';
import { router, type Href } from 'expo-router';
import { useState } from 'react';
import { Image, Pressable, StyleSheet, Text, View } from 'react-native';

import { run } from '@/features/notify';
import { pickPhotos } from '@/features/photos';
import { ReviewCard, Stars } from '@/features/review-card';

const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
type Icon = keyof typeof Ionicons.glyphMap;
type Filter = 'all' | 'unreplied' | 'photo' | 'low';

/**
 * 가게 꾸미기: 프로필처럼 위에 로고·이름·소개, 아래는 작업 사진 | 후기 탭.
 * 사진은 올리고 빼고, 후기는 답글·신고만 (지우기 없음).
 */
export default function Profile() {
  const { shop, profile, saveProfile, reviews, demoReview } = useBiz();
  const { auth } = useAuth();
  const sum = reviewSummary(reviews);
  const [tab, setTab] = useState<'photos' | 'reviews'>(sum.unreplied ? 'reviews' : 'photos');
  const [filter, setFilter] = useState<Filter>('all');
  if (!shop) return null;
  const score = profileScore(profile);
  const open = profile.hours.find((h) => !h.closed);

  const pickLogo = async () => {
    const [uri] = await pickPhotos('library', false);
    if (uri) await run(() => saveProfile({ logoUri: uri }));
  };
  const addGallery = async () => {
    const uris = await pickPhotos('library');
    if (!uris.length) return;
    const room = MAX.gallery - profile.gallery.length;
    await run(() => saveProfile({ gallery: [...profile.gallery, ...uris.slice(0, room).map((uri) => ({ id: uid(), uri, caption: '' }))] }));
  };
  const removeGallery = (id: string) => run(() => saveProfile({ gallery: profile.gallery.filter((g) => g.id !== id) }));
  // 점수 띠를 누르면 다음 할 일로 바로 간다.
  const next = () => {
    const m = score.missing[0] ?? '';
    if (m.includes('가격표')) router.push('/profile/menu');
    else if (m.includes('작업 사진')) addGallery();
    else router.push('/profile/intro');
  };

  const list = visibleReviews(reviews)
    .filter((r) => (filter === 'unreplied' ? !r.reply : filter === 'photo' ? r.photos.length > 0 : filter === 'low' ? r.rating <= 3 : true))
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt));

  return (
    <Screen
      tabs
      title="가게 꾸미기"
      right={
        <Pressable onPress={() => router.push('/qr')} accessibilityRole="button" accessibilityLabel="가게 링크 · QR" hitSlop={8} style={{ padding: 4 }}>
          <Ionicons name="qr-code-outline" size={22} color={C.ink} />
        </Pressable>
      }>
      {score.pct < 100 ? (
        <Pressable style={s.score} onPress={next} accessibilityRole="button" accessibilityLabel={`가게 ${score.pct}% 채움. 다음: ${score.missing[0]}`}>
          <View style={{ flex: 1, gap: 6 }}>
            <View style={s.scoreHead}>
              <Text style={s.scoreT}>{`가게 ${score.pct}% 채움`}</Text>
              <Text style={s.scoreNext} numberOfLines={1}>{`다음: ${score.missing[0]}`}</Text>
            </View>
            <View style={s.bar}>
              <View style={[s.fill, { width: `${score.pct}%` }]} />
            </View>
          </View>
          <Ionicons name="chevron-forward" size={18} color={C.accText} />
        </Pressable>
      ) : null}

      {/* 프로필 머리 */}
      <View style={s.head}>
        <Pressable onPress={pickLogo} style={s.logo} accessibilityRole="button" accessibilityLabel={profile.logoUri ? '로고 바꾸기' : '로고 올리기'}>
          {profile.logoUri ? <Image source={{ uri: profile.logoUri }} style={s.logoImg} accessibilityLabel="로고" /> : <Text style={s.logoT}>{shop.name.slice(0, 1)}</Text>}
          <View style={s.logoCam}>
            <Ionicons name="camera" size={11} color="#fff" />
          </View>
        </Pressable>
        <View style={{ flex: 1, gap: 3 }}>
          <Text style={s.name} numberOfLines={1}>
            {shop.name}
          </Text>
          {sum.count ? (
            <Pressable onPress={() => setTab('reviews')} style={s.rating} accessibilityRole="button" accessibilityLabel={`별점 ${ratingText(sum.avg)}, 후기 ${sum.count}개`}>
              <Ionicons name="star" size={14} color="#f59f00" />
              <Text style={s.ratingT}>{ratingText(sum.avg)}</Text>
              <Text style={s.ratingS}>{`· 후기 ${sum.count}`}</Text>
            </Pressable>
          ) : null}
          <Text style={s.intro} numberOfLines={2}>
            {profile.intro || '아직 가게 소개가 없어요'}
          </Text>
        </View>
      </View>
      <View style={s.btns}>
        <Pressable onPress={() => router.push('/profile/intro')} style={[s.btn, s.btnAcc]} accessibilityRole="button" accessibilityLabel="프로필 수정">
          <Text style={[s.btnT, { color: C.accText }]}>프로필 수정</Text>
        </Pressable>
        <Pressable onPress={() => router.push('/profile/preview')} style={s.btn} accessibilityRole="button" accessibilityLabel="손님 화면 미리보기">
          <Text style={s.btnT}>미리보기</Text>
        </Pressable>
      </View>
      {profile.tags.length ? (
        <View style={s.tags}>
          {profile.tags.map((t) => (
            <View key={t} style={s.tag}>
              <Text style={s.tagT}>{t}</Text>
            </View>
          ))}
        </View>
      ) : null}

      {/* 가격표 · 영업시간 · 예약 */}
      <View style={s.info}>
        <Info icon="pricetags-outline" text={profile.menu.length ? `가격표 ${profile.menu.length}` : '가격표 넣기'} warn={!profile.menu.length} href="/profile/menu" />
        <View style={s.infoSep} />
        <Info icon="time-outline" text={open ? `영업 ${open.open.slice(0, 2)}-${open.close.slice(0, 2)}` : '영업시간'} href="/profile/hours" />
        <View style={s.infoSep} />
        <Info icon="calendar-outline" text={profile.booking.auto ? '바로 확정' : '수락 후 확정'} href="/booking-settings" />
      </View>

      {/* 작업 사진 | 후기 */}
      <View style={s.tabs} accessibilityRole="tablist">
        <TabBtn on={tab === 'photos'} onPress={() => setTab('photos')} label="작업 사진" n={`${profile.gallery.length}`} />
        <TabBtn on={tab === 'reviews'} onPress={() => setTab('reviews')} label="후기" n={`${sum.count}`} badge={sum.unreplied} />
      </View>

      {tab === 'photos' ? (
        <>
          <View style={s.subHead}>
            <Text style={s.subT}>{`${profile.gallery.length}/${MAX.gallery}장 · 완료 사진을 올리면 좋아요`}</Text>
            {profile.gallery.length < MAX.gallery ? (
              <Pressable onPress={addGallery} accessibilityRole="button" accessibilityLabel="작업 사진 올리기" hitSlop={8} style={s.add}>
                <Ionicons name="add" size={17} color={C.accText} />
                <Text style={s.addT}>올리기</Text>
              </Pressable>
            ) : null}
          </View>
          {profile.gallery.length ? (
            <View style={s.gal}>
              {profile.gallery.map((g) => (
                <View key={g.id} style={s.galItem}>
                  <Image source={{ uri: g.uri }} style={s.galImg} accessibilityLabel={g.caption || '작업 사진'} />
                  <Pressable onPress={() => removeGallery(g.id)} style={s.del} accessibilityRole="button" accessibilityLabel="사진 빼기" hitSlop={6}>
                    <Ionicons name="close" size={13} color="#fff" />
                  </Pressable>
                </View>
              ))}
            </View>
          ) : (
            <Pressable onPress={addGallery} style={s.empty} accessibilityRole="button" accessibilityLabel="작업 사진 올리기">
              <Ionicons name="images-outline" size={24} color={C.mut} />
              <Text style={s.emptyT}>맡김으로 끝낸 일의 완료 사진을 올려 보세요</Text>
            </Pressable>
          )}
        </>
      ) : (
        <>
          {sum.count ? (
            <View style={s.sum}>
              <View style={s.sumL}>
                <Text style={s.avg}>{ratingText(sum.avg)}</Text>
                <Stars n={sum.avg} size={13} />
                <Text style={s.sumS}>{`후기 ${sum.count}개`}</Text>
              </View>
              <View style={{ flex: 1, gap: 4 }}>
                {sum.dist.map((d) => (
                  <View key={d.n} style={s.distRow}>
                    <Text style={s.distN}>{d.n}</Text>
                    <View style={s.distBar}>
                      <View style={[s.distFill, { width: `${(d.count / sum.count) * 100}%` }]} />
                    </View>
                    <Text style={s.distC}>{d.count}</Text>
                  </View>
                ))}
              </View>
            </View>
          ) : null}
          {auth.demo ? (
            <Pressable onPress={() => run(demoReview)} style={s.demo} accessibilityRole="button" accessibilityLabel="시연: 손님 후기 들어오기">
              <Text style={s.demoT}>시연 모드</Text>
              <Text style={s.demoA}>손님 후기 들어오기 ›</Text>
            </Pressable>
          ) : null}
          {sum.count ? (
            <View style={s.filters}>
              {(
                [
                  ['all', '전체'],
                  ['unreplied', `답글 대기 ${sum.unreplied}`],
                  ['photo', '사진 후기'],
                  ['low', '별 3개 이하'],
                ] as [Filter, string][]
              ).map(([k, label]) => (
                <Pressable key={k} onPress={() => setFilter(k)} style={[s.chip, filter === k && s.chipOn]} accessibilityRole="radio" accessibilityState={{ checked: filter === k }}>
                  <Text style={[s.chipT, filter === k && s.chipOnT]}>{label}</Text>
                </Pressable>
              ))}
            </View>
          ) : null}
          {list.length ? (
            <View>
              {list.map((r, i) => (
                <View key={r.id} style={i ? s.line : undefined}>
                  <ReviewCard r={r} onPress={() => router.push(`/review/${r.id}`)} />
                </View>
              ))}
            </View>
          ) : (
            <View style={s.empty}>
              <Ionicons name="chatbubbles-outline" size={24} color={C.mut} />
              <Text style={s.emptyT}>{sum.count ? '이 조건에 맞는 후기가 없어요' : '맡김으로 결제한 손님이 후기를 남기면 여기 모여요'}</Text>
            </View>
          )}
          <Note>후기는 맡김 결제 손님만 남길 수 있어요. 사장님은 지우거나 고칠 수 없고 답글과 신고만 할 수 있어요.</Note>
        </>
      )}
    </Screen>
  );
}

function Info({ icon, text, href, warn }: { icon: Icon; text: string; href: Href; warn?: boolean }) {
  return (
    <Pressable onPress={() => router.push(href)} style={s.infoItem} accessibilityRole="button" accessibilityLabel={text}>
      <Ionicons name={icon} size={16} color={warn ? C.accText : C.ink} />
      <Text style={[s.infoT, warn && { color: C.accText }]} numberOfLines={1}>
        {text}
      </Text>
    </Pressable>
  );
}

function TabBtn({ on, onPress, label, n, badge }: { on: boolean; onPress: () => void; label: string; n: string; badge?: number }) {
  return (
    <Pressable onPress={onPress} style={[s.tab, on && s.tabOn]} accessibilityRole="tab" accessibilityState={{ selected: on }} accessibilityLabel={`${label} ${n}${badge ? `, 답글 대기 ${badge}` : ''}`}>
      <Text style={[s.tabT, on && s.tabTOn]}>
        {label} <Text style={s.tabN}>{n}</Text>
      </Text>
      {badge ? (
        <View style={s.badge}>
          <Text style={s.badgeT}>{badge}</Text>
        </View>
      ) : null}
    </Pressable>
  );
}

const s = StyleSheet.create({
  score: { flexDirection: 'row', alignItems: 'center', gap: 10, backgroundColor: C.accSoft, borderRadius: 14, paddingHorizontal: 14, paddingVertical: 12 },
  scoreHead: { flexDirection: 'row', alignItems: 'baseline', gap: 8 },
  scoreT: { fontSize: 15, fontWeight: '800', color: C.accText },
  scoreNext: { flex: 1, fontSize: 13, color: C.ink },
  bar: { height: 5, borderRadius: 3, backgroundColor: '#ffe1cf', overflow: 'hidden' },
  fill: { height: 5, borderRadius: 3, backgroundColor: C.acc },

  head: { flexDirection: 'row', alignItems: 'center', gap: 16 },
  logo: { width: 84, height: 84, borderRadius: 42, backgroundColor: C.ink, alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: C.line },
  logoImg: { width: 82, height: 82, borderRadius: 41 },
  logoT: { color: '#fff', fontSize: 28, fontWeight: '800' },
  logoCam: { position: 'absolute', right: 0, bottom: 0, width: 24, height: 24, borderRadius: 12, backgroundColor: C.ink, borderWidth: 2, borderColor: '#fff', alignItems: 'center', justifyContent: 'center' },
  name: { fontSize: 21, fontWeight: '800', color: C.ink, letterSpacing: -0.3 },
  rating: { flexDirection: 'row', alignItems: 'center', gap: 3, alignSelf: 'flex-start' },
  ratingT: { fontSize: 14, fontWeight: '800', color: C.ink },
  ratingS: { fontSize: 13, color: C.mut },
  intro: { fontSize: 13, color: C.mut, lineHeight: 19 },

  btns: { flexDirection: 'row', gap: 8, marginTop: -4 },
  btn: { flex: 1, height: 40, borderRadius: 10, borderWidth: 1.5, borderColor: C.line, alignItems: 'center', justifyContent: 'center' },
  btnAcc: { borderColor: C.accText },
  btnT: { fontSize: 14, fontWeight: '700', color: C.ink },
  tags: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: -6 },
  tag: { backgroundColor: C.soft, borderRadius: 999, paddingHorizontal: 11, paddingVertical: 6 },
  tagT: { fontSize: 12, fontWeight: '600', color: C.ink },

  info: { flexDirection: 'row', alignItems: 'center', borderTopWidth: StyleSheet.hairlineWidth, borderBottomWidth: StyleSheet.hairlineWidth, borderColor: C.line },
  infoItem: { flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 5, paddingVertical: 13 },
  infoT: { fontSize: 13, fontWeight: '600', color: C.ink },
  infoSep: { width: StyleSheet.hairlineWidth, height: 18, backgroundColor: C.line },

  tabs: { flexDirection: 'row', borderBottomWidth: 1, borderBottomColor: C.line, marginTop: -4 },
  tab: { flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 5, paddingVertical: 12, borderBottomWidth: 2, borderBottomColor: 'transparent', marginBottom: -1 },
  tabOn: { borderBottomColor: C.ink },
  tabT: { fontSize: 15, fontWeight: '600', color: C.mut },
  tabTOn: { color: C.ink, fontWeight: '800' },
  tabN: { fontWeight: '600' },
  badge: { minWidth: 18, height: 18, borderRadius: 9, backgroundColor: C.acc, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 5 },
  badgeT: { color: '#fff', fontSize: 11, fontWeight: '800' },

  subHead: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: -6 },
  subT: { fontSize: 13, color: C.mut },
  add: { flexDirection: 'row', alignItems: 'center', gap: 2 },
  addT: { fontSize: 14, fontWeight: '700', color: C.accText },
  gal: { flexDirection: 'row', flexWrap: 'wrap', marginHorizontal: -2, marginTop: -8 },
  galItem: { width: '33.3333%', aspectRatio: 1, padding: 2 },
  galImg: { width: '100%', height: '100%', borderRadius: 8, backgroundColor: C.soft },
  del: { position: 'absolute', top: 7, right: 7, width: 22, height: 22, borderRadius: 11, backgroundColor: 'rgba(0,0,0,.5)', alignItems: 'center', justifyContent: 'center' },
  empty: { borderWidth: 1.5, borderStyle: 'dashed', borderColor: '#c9cbd1', borderRadius: 14, paddingVertical: 26, paddingHorizontal: 16, alignItems: 'center', gap: 6 },
  emptyT: { fontSize: 13, color: C.mut, textAlign: 'center' },

  sum: { flexDirection: 'row', alignItems: 'center', gap: 18, backgroundColor: C.soft, borderRadius: 16, padding: 16, marginTop: -6 },
  sumL: { alignItems: 'center', gap: 4, width: 86 },
  avg: { fontSize: 34, fontWeight: '800', color: C.ink, letterSpacing: -1 },
  sumS: { fontSize: 12, color: C.mut },
  distRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  distN: { width: 10, fontSize: 12, color: C.mut, textAlign: 'right' },
  distBar: { flex: 1, height: 6, borderRadius: 3, backgroundColor: '#e3e4e8', overflow: 'hidden' },
  distFill: { height: 6, borderRadius: 3, backgroundColor: '#f59f00' },
  distC: { width: 16, fontSize: 12, color: C.mut },

  demo: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', backgroundColor: C.soft, borderRadius: 10, paddingHorizontal: 12, paddingVertical: 9 },
  demoT: { fontSize: 12, fontWeight: '700', color: C.mut },
  demoA: { fontSize: 13, fontWeight: '700', color: C.ink },
  filters: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  chip: { borderWidth: 1, borderColor: C.line, borderRadius: 999, paddingHorizontal: 12, paddingVertical: 7 },
  chipOn: { backgroundColor: C.ink, borderColor: C.ink },
  chipT: { fontSize: 13, fontWeight: '600', color: C.ink },
  chipOnT: { color: '#fff' },
  line: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: C.line },
});
