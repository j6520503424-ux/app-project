import Ionicons from '@expo/vector-icons/Ionicons';
import { colors as C, hoursSummary, industryOf, MAX, Note, openState, priceText, profileScore, Screen, useBiz } from '@matgim/core';
import { router, type Href } from 'expo-router';
import { Image, Pressable, StyleSheet, Text, View } from 'react-native';

import { run } from '@/features/notify';
import { pickPhotos } from '@/features/photos';

const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
type Icon = keyof typeof Ionicons.glyphMap;

/**
 * 가게 꾸미기: 위는 손님이 보는 가게 머리 부분 그대로(사진·로고는 그 자리에서 바꾼다),
 * 아래는 손님에게 보이는 정보 목록과 작업 사진. 전체 미리보기는 따로 연다.
 */
export default function Profile() {
  const { shop, profile, saveProfile } = useBiz();
  if (!shop) return null;
  const score = profileScore(profile);
  const st = openState(profile.hours);
  const ind = industryOf(shop.industry);
  const cheapest = profile.menu.length ? profile.menu.reduce((a, b) => (b.price < a.price ? b : a)) : null;

  const pickOne = async (key: 'coverUri' | 'logoUri') => {
    const [uri] = await pickPhotos('library', false);
    if (uri) await run(() => saveProfile({ [key]: uri }));
  };
  const addGallery = async () => {
    const uris = await pickPhotos('library');
    if (!uris.length) return;
    const room = MAX.gallery - profile.gallery.length;
    await run(() => saveProfile({ gallery: [...profile.gallery, ...uris.slice(0, room).map((uri) => ({ id: uid(), uri, caption: '' }))] }));
  };
  // 점수 띠를 누르면 다음 할 일로 바로 간다.
  const next = () => {
    const m = score.missing[0] ?? '';
    if (m.includes('가격표')) router.push('/profile/menu');
    else if (m.includes('소개') || m.includes('특징')) router.push('/profile/intro');
    else if (m.includes('대표 사진')) pickOne('coverUri');
    else if (m.includes('로고')) pickOne('logoUri');
    else addGallery();
  };
  const removeGallery = (id: string) => run(() => saveProfile({ gallery: profile.gallery.filter((g) => g.id !== id) }));

  return (
    <Screen
      tabs
      title="가게 꾸미기"
      right={
        <View style={s.icons}>
          <Pressable onPress={() => router.push('/profile/preview')} accessibilityRole="button" accessibilityLabel="손님 화면 미리보기" hitSlop={8} style={s.icon}>
            <Ionicons name="eye-outline" size={23} color={C.ink} />
          </Pressable>
          <Pressable onPress={() => router.push('/qr')} accessibilityRole="button" accessibilityLabel="가게 링크 · QR" hitSlop={8} style={s.icon}>
            <Ionicons name="qr-code-outline" size={21} color={C.ink} />
          </Pressable>
        </View>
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

      {/* 손님 화면의 머리 부분과 같은 모양 */}
      <View style={s.hero}>
        <View style={s.cover}>
          {profile.coverUri ? (
            <Image source={{ uri: profile.coverUri }} style={s.coverImg} accessibilityLabel="대표 사진" />
          ) : (
            <View style={s.coverEmpty}>
              <Ionicons name="image-outline" size={28} color={C.mut} />
              <Text style={s.coverEmptyT}>가게 앞이나 작업하는 모습이 좋아요</Text>
            </View>
          )}
          <Pressable onPress={() => pickOne('coverUri')} style={s.coverBtn} accessibilityRole="button" accessibilityLabel={profile.coverUri ? '대표 사진 바꾸기' : '대표 사진 올리기'}>
            <Ionicons name="camera-outline" size={15} color="#fff" />
            <Text style={s.coverBtnT}>{profile.coverUri ? '사진 바꾸기' : '사진 올리기'}</Text>
          </Pressable>
        </View>
        <Pressable onPress={() => pickOne('logoUri')} style={s.logo} accessibilityRole="button" accessibilityLabel={profile.logoUri ? '로고 바꾸기' : '로고 올리기'}>
          {profile.logoUri ? <Image source={{ uri: profile.logoUri }} style={s.logoImg} accessibilityLabel="로고" /> : <Text style={s.logoT}>{shop.name.slice(0, 1)}</Text>}
          <View style={s.logoCam}>
            <Ionicons name="camera" size={11} color="#fff" />
          </View>
        </Pressable>
        <View style={s.heroBody}>
          <Text style={s.name} numberOfLines={1}>
            {shop.name}
          </Text>
          <Text style={s.meta} numberOfLines={1}>
            {ind.name} · {shop.address}
          </Text>
          <View style={s.openRow}>
            <View style={[s.dot, { backgroundColor: st.open ? '#1f9d55' : C.mut }]} />
            <Text style={[s.openT, { color: st.open ? '#1f9d55' : C.mut }]}>{st.text}</Text>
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
        </View>
      </View>

      <Text style={s.sec}>손님에게 보이는 정보</Text>
      <View style={s.panel}>
        <Item icon="chatbubble-ellipses-outline" title="소개 · 특징" sub={profile.intro || '아직 소개가 없어요'} need={profile.intro.trim().length < 20} href="/profile/intro" />
        <Item
          icon="pricetags-outline"
          title="가격표"
          value={profile.menu.length ? `${profile.menu.length}개` : undefined}
          sub={cheapest ? `${priceText(cheapest)}~ · ${profile.menu.slice(0, 2).map((m) => m.name).join(', ')}` : '손님은 가격표에서 골라 예약해요'}
          need={!profile.menu.length}
          href="/profile/menu"
        />
        <Item icon="time-outline" title="영업시간" sub={hoursSummary(profile.hours).join(' · ')} href="/profile/hours" />
        <Item
          icon="calendar-outline"
          title="예약 받는 방법"
          sub={`${profile.booking.auto ? '빈 시간 바로 확정' : '사장님이 수락'} · ${profile.booking.slot}분 간격 · 같은 시간 ${profile.booking.capacity}명`}
          href="/booking-settings"
          last
        />
      </View>

      <View style={s.galHead}>
        <Text style={s.sec}>
          작업 사진 <Text style={s.secN}>{`${profile.gallery.length}/${MAX.gallery}`}</Text>
        </Text>
        {profile.gallery.length < MAX.gallery ? (
          <Pressable onPress={addGallery} accessibilityRole="button" accessibilityLabel="작업 사진 올리기" hitSlop={8} style={s.galAdd}>
            <Ionicons name="add" size={17} color={C.accText} />
            <Text style={s.galAddT}>올리기</Text>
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
        <Pressable onPress={addGallery} style={s.galEmpty} accessibilityRole="button" accessibilityLabel="작업 사진 올리기">
          <Ionicons name="images-outline" size={24} color={C.mut} />
          <Text style={s.galEmptyT}>맡김으로 끝낸 일의 완료 사진을 올려 보세요</Text>
        </Pressable>
      )}

      <Pressable onPress={() => router.push('/profile/preview')} style={s.preview} accessibilityRole="button" accessibilityLabel="손님 화면 미리보기">
        <Ionicons name="eye-outline" size={20} color={C.ink} />
        <View style={{ flex: 1 }}>
          <Text style={s.previewT}>손님 화면 미리보기</Text>
          <Text style={s.previewS}>예약하는 손님에게 보이는 그대로</Text>
        </View>
        <Ionicons name="chevron-forward" size={18} color={C.mut} />
      </Pressable>
      <Note>가게 이름·주소·전화는 ‘내 가게’ 탭에서 바꿔요.</Note>
    </Screen>
  );
}

function Item({ icon, title, sub, value, href, need, last }: { icon: Icon; title: string; sub: string; value?: string; href: Href; need?: boolean; last?: boolean }) {
  return (
    <Pressable onPress={() => router.push(href)} style={({ pressed }) => [s.item, !last && s.itemLine, pressed && { backgroundColor: C.soft }]} accessibilityRole="button" accessibilityLabel={title}>
      <View style={[s.itemIc, need && { backgroundColor: C.accSoft }]}>
        <Ionicons name={icon} size={18} color={need ? C.accText : C.ink} />
      </View>
      <View style={{ flex: 1, gap: 2 }}>
        <View style={s.itemHead}>
          <Text style={s.itemT}>{title}</Text>
          {value ? <Text style={s.itemV}>{value}</Text> : null}
          {need ? (
            <View style={s.need}>
              <Text style={s.needT}>채워 주세요</Text>
            </View>
          ) : null}
        </View>
        <Text style={s.itemS} numberOfLines={1}>
          {sub}
        </Text>
      </View>
      <Ionicons name="chevron-forward" size={17} color="#b4b6bc" />
    </Pressable>
  );
}

const s = StyleSheet.create({
  icons: { flexDirection: 'row', gap: 4 },
  icon: { padding: 4 },

  score: { flexDirection: 'row', alignItems: 'center', gap: 10, backgroundColor: C.accSoft, borderRadius: 14, paddingHorizontal: 14, paddingVertical: 12 },
  scoreHead: { flexDirection: 'row', alignItems: 'baseline', gap: 8 },
  scoreT: { fontSize: 15, fontWeight: '800', color: C.accText },
  scoreNext: { flex: 1, fontSize: 13, color: C.ink },
  bar: { height: 5, borderRadius: 3, backgroundColor: '#ffe1cf', overflow: 'hidden' },
  fill: { height: 5, borderRadius: 3, backgroundColor: C.acc },

  hero: { borderWidth: 1, borderColor: C.line, borderRadius: 18, overflow: 'hidden', backgroundColor: '#fff' },
  cover: { height: 168, backgroundColor: '#eceef2' },
  coverImg: { width: '100%', height: '100%' },
  coverEmpty: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 6 },
  coverEmptyT: { fontSize: 13, color: C.mut },
  coverBtn: { position: 'absolute', right: 10, top: 10, flexDirection: 'row', alignItems: 'center', gap: 4, backgroundColor: 'rgba(0,0,0,.55)', borderRadius: 999, paddingHorizontal: 10, paddingVertical: 6 },
  coverBtnT: { color: '#fff', fontSize: 12, fontWeight: '700' },
  logo: { position: 'absolute', left: 16, top: 168 - 30, width: 60, height: 60, borderRadius: 30, borderWidth: 3, borderColor: '#fff', backgroundColor: C.ink, alignItems: 'center', justifyContent: 'center' },
  logoImg: { width: 54, height: 54, borderRadius: 27 },
  logoT: { color: '#fff', fontSize: 21, fontWeight: '800' },
  logoCam: { position: 'absolute', right: -3, bottom: -3, width: 22, height: 22, borderRadius: 11, backgroundColor: C.ink, borderWidth: 2, borderColor: '#fff', alignItems: 'center', justifyContent: 'center' },
  heroBody: { paddingHorizontal: 16, paddingTop: 38, paddingBottom: 16, gap: 4 },
  name: { fontSize: 22, fontWeight: '800', color: C.ink, letterSpacing: -0.3 },
  meta: { fontSize: 13, color: C.mut },
  openRow: { flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 2 },
  dot: { width: 7, height: 7, borderRadius: 4 },
  openT: { fontSize: 13, fontWeight: '700' },
  tags: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 8 },
  tag: { backgroundColor: C.soft, borderRadius: 999, paddingHorizontal: 10, paddingVertical: 5 },
  tagT: { fontSize: 12, fontWeight: '600', color: C.ink },

  sec: { fontSize: 16, fontWeight: '800', color: C.ink, marginTop: 6 },
  secN: { fontSize: 14, fontWeight: '600', color: C.mut },
  panel: { borderWidth: 1, borderColor: C.line, borderRadius: 16, overflow: 'hidden', marginTop: -4 },
  item: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 14, paddingVertical: 13, backgroundColor: '#fff' },
  itemLine: { borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: C.line },
  itemIc: { width: 34, height: 34, borderRadius: 10, backgroundColor: C.soft, alignItems: 'center', justifyContent: 'center' },
  itemHead: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  itemT: { fontSize: 15, fontWeight: '700', color: C.ink },
  itemV: { fontSize: 13, fontWeight: '700', color: C.mut },
  itemS: { fontSize: 13, color: C.mut },
  need: { backgroundColor: C.accSoft, borderRadius: 999, paddingHorizontal: 7, paddingVertical: 2 },
  needT: { fontSize: 11, fontWeight: '700', color: C.accText },

  galHead: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 6 },
  galAdd: { flexDirection: 'row', alignItems: 'center', gap: 2, marginTop: 6 },
  galAddT: { fontSize: 14, fontWeight: '700', color: C.accText },
  gal: { flexDirection: 'row', flexWrap: 'wrap', marginHorizontal: -2, marginTop: -6 },
  galItem: { width: '33.3333%', aspectRatio: 1, padding: 2 },
  galImg: { width: '100%', height: '100%', borderRadius: 10, backgroundColor: C.soft },
  del: { position: 'absolute', top: 7, right: 7, width: 22, height: 22, borderRadius: 11, backgroundColor: 'rgba(0,0,0,.5)', alignItems: 'center', justifyContent: 'center' },
  galEmpty: { borderWidth: 1.5, borderStyle: 'dashed', borderColor: '#c9cbd1', borderRadius: 14, paddingVertical: 26, alignItems: 'center', gap: 6, marginTop: -4 },
  galEmptyT: { fontSize: 13, color: C.mut },

  preview: { flexDirection: 'row', alignItems: 'center', gap: 12, borderWidth: 1, borderColor: C.line, borderRadius: 16, paddingHorizontal: 14, paddingVertical: 14, marginTop: 6 },
  previewT: { fontSize: 15, fontWeight: '700', color: C.ink },
  previewS: { fontSize: 12, color: C.mut, marginTop: 1 },
});
