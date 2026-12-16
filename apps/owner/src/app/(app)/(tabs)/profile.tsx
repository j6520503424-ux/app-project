import Ionicons from '@expo/vector-icons/Ionicons';
import { Btn, Card, colors as C, H, hoursSummary, MAX, Note, profileScore, Screen, ShopView, TAG_OPTIONS, useBiz } from '@matgim/core';
import { router, type Href } from 'expo-router';
import { Image, Pressable, StyleSheet, Text, View } from 'react-native';

import { run } from '@/features/notify';
import { pickPhotos } from '@/features/photos';

const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 6);

export default function Profile() {
  const { shop, profile, saveProfile, stats } = useBiz();
  if (!shop) return null;
  const score = profileScore(profile);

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
  const removeGallery = (id: string) => run(() => saveProfile({ gallery: profile.gallery.filter((g) => g.id !== id) }));

  return (
    <Screen tabs title="가게 꾸미기">
      <Card tone={score.pct === 100 ? 'soft' : 'acc'}>
        <View style={s.head}>
          <Text style={s.scoreT}>손님에게 보이는 가게</Text>
          <Text style={s.scoreN}>{score.pct}%</Text>
        </View>
        <View style={s.bar}>
          <View style={[s.fill, { width: `${score.pct}%` }]} />
        </View>
        <Text style={s.scoreB}>{score.missing.length ? `다음 할 일: ${score.missing[0]} · 채울수록 손님이 고르기 쉬워요.` : '다 채웠어요. 작업 사진은 자주 바꿔 주면 좋아요.'}</Text>
      </Card>

      <H>대표 사진 · 로고</H>
      <View style={s.coverBox}>
        {profile.coverUri ? <Image source={{ uri: profile.coverUri }} style={s.cover} accessibilityLabel="대표 사진" /> : <Text style={s.coverEmpty}>가게 앞이나 작업하는 모습이 좋아요</Text>}
        <View style={s.logo}>
          {profile.logoUri ? <Image source={{ uri: profile.logoUri }} style={s.logoImg} accessibilityLabel="로고" /> : <Text style={s.logoT}>{shop.name.slice(0, 1)}</Text>}
        </View>
      </View>
      <View style={s.row}>
        <Btn label={profile.coverUri ? '대표 사진 바꾸기' : '대표 사진 올리기'} kind="line" onPress={() => pickOne('coverUri')} style={{ flex: 1 }} />
        <Btn label={profile.logoUri ? '로고 바꾸기' : '로고 올리기'} kind="line" onPress={() => pickOne('logoUri')} style={{ flex: 1 }} />
      </View>

      <H>가게 정보</H>
      <Item
        icon="chatbubble-ellipses-outline"
        title="소개 · 특징 · 공지"
        sub={profile.intro ? profile.intro : '아직 소개가 없어요'}
        extra={profile.tags.length ? profile.tags.join(' · ') : `특징 태그 예: ${TAG_OPTIONS.slice(0, 3).join(', ')}`}
        href="/profile/intro"
      />
      <Item icon="pricetags-outline" title={`가격표 ${profile.menu.length}개`} sub={profile.menu.length ? profile.menu.slice(0, 3).map((m) => m.name).join(' · ') : '손님은 가격표에서 골라 예약해요. 꼭 넣어 주세요.'} warn={!profile.menu.length} href="/profile/menu" />
      <Item icon="time-outline" title="영업시간" sub={hoursSummary(profile.hours).join(' · ')} href="/profile/hours" />
      <Item icon="calendar-outline" title="예약 받는 방법" sub={`${profile.booking.auto ? '빈 시간 바로 확정' : '사장님이 수락'} · ${profile.booking.slot}분 간격 · 같은 시간 ${profile.booking.capacity}명`} href="/booking-settings" />

      <H sub={`최대 ${MAX.gallery}장. 맡김으로 끝낸 일의 완료 사진을 올리면 좋아요.`}>{`작업 사진 ${profile.gallery.length}`}</H>
      <View style={s.gal}>
        {profile.gallery.map((g) => (
          <View key={g.id} style={s.galItem}>
            <Image source={{ uri: g.uri }} style={s.galImg} accessibilityLabel={g.caption || '작업 사진'} />
            <Pressable onPress={() => removeGallery(g.id)} style={s.del} accessibilityRole="button" accessibilityLabel="사진 빼기" hitSlop={6}>
              <Ionicons name="close" size={16} color="#fff" />
            </Pressable>
          </View>
        ))}
        {profile.gallery.length < MAX.gallery ? (
          <Pressable onPress={addGallery} style={[s.galItem, s.add]} accessibilityRole="button" accessibilityLabel="작업 사진 올리기">
            <Ionicons name="add" size={26} color={C.mut} />
            <Text style={s.addT}>사진 올리기</Text>
          </Pressable>
        ) : null}
      </View>

      <H sub="별점·후기는 맡김 결제 뒤 손님이 남긴 것만 보여요.">손님에게 이렇게 보여요</H>
      <ShopView shop={shop} profile={profile} reviews={stats.reviews} compact />
      <Btn label="가게 링크 · QR 보내기" kind="line" onPress={() => router.push('/qr')} />
      <Note>가게 이름·주소·전화는 ‘내 가게 › 가게 정보 고치기’에서 바꿔요.</Note>
    </Screen>
  );
}

function Item({ icon, title, sub, extra, href, warn }: { icon: keyof typeof Ionicons.glyphMap; title: string; sub: string; extra?: string; href: Href; warn?: boolean }) {
  return (
    <Card onPress={() => router.push(href)} label={title}>
      <View style={s.item}>
        <Ionicons name={icon} size={22} color={warn ? C.accText : C.ink} />
        <View style={{ flex: 1, gap: 2 }}>
          <Text style={s.itemT}>{title}</Text>
          <Text style={[s.itemS, warn && { color: C.accText }]} numberOfLines={2}>
            {sub}
          </Text>
          {extra ? (
            <Text style={s.itemX} numberOfLines={1}>
              {extra}
            </Text>
          ) : null}
        </View>
        <Ionicons name="chevron-forward" size={18} color={C.mut} />
      </View>
    </Card>
  );
}

const s = StyleSheet.create({
  head: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  scoreT: { fontSize: 16, fontWeight: '800', color: C.ink },
  scoreN: { fontSize: 20, fontWeight: '800', color: C.accText },
  bar: { height: 8, borderRadius: 4, backgroundColor: '#ffe1cf', overflow: 'hidden' },
  fill: { height: 8, borderRadius: 4, backgroundColor: C.acc },
  scoreB: { fontSize: 13, color: C.ink, lineHeight: 19 },
  coverBox: { height: 150, borderRadius: 16, backgroundColor: '#eceef2', alignItems: 'center', justifyContent: 'center', marginBottom: 22 },
  cover: { width: '100%', height: '100%', borderRadius: 16 },
  coverEmpty: { fontSize: 13, color: C.mut },
  logo: { position: 'absolute', left: 14, bottom: -24, width: 56, height: 56, borderRadius: 28, borderWidth: 3, borderColor: '#fff', backgroundColor: C.ink, alignItems: 'center', justifyContent: 'center', overflow: 'hidden' },
  logoImg: { width: '100%', height: '100%' },
  logoT: { color: '#fff', fontSize: 20, fontWeight: '800' },
  row: { flexDirection: 'row', gap: 8 },
  item: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  itemT: { fontSize: 16, fontWeight: '700', color: C.ink },
  itemS: { fontSize: 13, color: C.mut, lineHeight: 19 },
  itemX: { fontSize: 12, color: C.accText, fontWeight: '600' },
  gal: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  galItem: { width: '31.6%', aspectRatio: 1, borderRadius: 12, overflow: 'hidden' },
  galImg: { width: '100%', height: '100%', backgroundColor: C.soft },
  del: { position: 'absolute', top: 6, right: 6, width: 26, height: 26, borderRadius: 13, backgroundColor: 'rgba(0,0,0,.55)', alignItems: 'center', justifyContent: 'center' },
  add: { borderWidth: 1.5, borderStyle: 'dashed', borderColor: '#c9cbd1', alignItems: 'center', justifyContent: 'center', gap: 2 },
  addT: { fontSize: 12, color: C.mut },
});
