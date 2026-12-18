import { Btn, colors as C, Field, H, MAX, Note, Screen, TAG_OPTIONS, useBiz } from '@matgim/core';
import { router } from 'expo-router';
import { useState } from 'react';
import { Image, Pressable, StyleSheet, Text, View } from 'react-native';

import { run, toast } from '@/features/notify';
import { pickPhotos } from '@/features/photos';

export default function Intro() {
  const { profile, saveProfile, shop } = useBiz();
  const [intro, setIntro] = useState(profile.intro);
  const [tags, setTags] = useState(profile.tags);
  const [notice, setNotice] = useState(profile.notice);
  const [busy, setBusy] = useState(false);
  // 사진은 고르는 즉시 저장 (글은 아래 저장 버튼으로)
  const pickOne = async (key: 'coverUri' | 'logoUri') => {
    const [uri] = await pickPhotos('library', false);
    if (uri) await run(() => saveProfile({ [key]: uri }));
  };
  const toggle = (t: string) => setTags(tags.includes(t) ? tags.filter((x) => x !== t) : tags.length < MAX.tags ? [...tags, t] : tags);
  return (
    <Screen
      title="프로필 수정"
      onBack={() => router.back()}
      footer={
        <Btn
          label="저장"
          busy={busy}
          onPress={async () => {
            setBusy(true);
            const ok = await run(() => saveProfile({ intro: intro.trim(), tags, notice: notice.trim() }));
            setBusy(false);
            if (ok) {
      toast('가게 소개를 저장했어요');
      router.back();
    }
          }}
        />
      }>
      <H sub="손님 화면 맨 위에 크게 보여요. 가게 앞이나 작업하는 모습이 좋아요.">대표 사진 · 로고</H>
      <View style={s.photos}>
        <Pressable onPress={() => pickOne('coverUri')} style={s.cover} accessibilityRole="button" accessibilityLabel={profile.coverUri ? '대표 사진 바꾸기' : '대표 사진 올리기'}>
          {profile.coverUri ? <Image source={{ uri: profile.coverUri }} style={s.img} accessibilityLabel="대표 사진" /> : null}
          <View style={s.pill}>
            <Text style={s.pillT}>{profile.coverUri ? '대표 사진 바꾸기' : '+ 대표 사진'}</Text>
          </View>
        </Pressable>
        <Pressable onPress={() => pickOne('logoUri')} style={s.logo} accessibilityRole="button" accessibilityLabel={profile.logoUri ? '로고 바꾸기' : '로고 올리기'}>
          {profile.logoUri ? <Image source={{ uri: profile.logoUri }} style={s.img} accessibilityLabel="로고" /> : <Text style={s.logoT}>{shop?.name.slice(0, 1)}</Text>}
          <View style={[s.pill, { right: undefined, alignSelf: 'center' }]}>
            <Text style={s.pillT}>로고</Text>
          </View>
        </Pressable>
      </View>
      <Field
        label="가게 소개"
        value={intro}
        onChangeText={(v) => setIntro(v.slice(0, MAX.intro))}
        multiline
        style={{ minHeight: 120, textAlignVertical: 'top' }}
        placeholder={`예: ${shop?.name ?? '저희 가게'}는 10년째 이 동네에서 하고 있어요. 맡기실 때 상태를 사진으로 먼저 보내 드려요.`}
        hint={`${intro.length}/${MAX.intro}자 · 경력, 잘하는 것, 손님이 걱정하는 부분을 어떻게 하는지 적으면 좋아요.`}
      />
      <H sub={`최대 ${MAX.tags}개 · 가게 이름 아래에 보여요.`}>{`특징 ${tags.length}/${MAX.tags}`}</H>
      <View style={s.wrap}>
        {TAG_OPTIONS.map((t) => {
          const on = tags.includes(t);
          return (
            <Pressable key={t} onPress={() => toggle(t)} style={[s.chip, on && s.on]} accessibilityRole="checkbox" accessibilityState={{ checked: on }}>
              <Text style={[s.t, on && s.onT]}>{t}</Text>
            </Pressable>
          );
        })}
      </View>
      <Field
        label="공지 (선택)"
        value={notice}
        onChangeText={(v) => setNotice(v.slice(0, MAX.notice))}
        placeholder="예: 12월 24~25일은 쉬어요"
        hint="임시 휴무·이벤트처럼 잠깐 알릴 것. 다 지나면 지워 주세요."
      />
      <Note>전화번호·계좌번호·다른 사이트 주소는 소개에 넣을 수 없어요. 맡김 밖 거래는 사진 기록과 추가금 보호를 받지 못해요.</Note>
    </Screen>
  );
}

const s = StyleSheet.create({
  photos: { flexDirection: 'row', gap: 8, marginTop: -6 },
  cover: { flex: 1, height: 104, borderRadius: 14, overflow: 'hidden', backgroundColor: '#eceef2' },
  logo: { width: 104, height: 104, borderRadius: 52, overflow: 'hidden', backgroundColor: C.ink, alignItems: 'center', justifyContent: 'center' },
  logoT: { color: '#fff', fontSize: 30, fontWeight: '800' },
  img: { width: '100%', height: '100%' },
  pill: { position: 'absolute', bottom: 8, right: 8, backgroundColor: 'rgba(0,0,0,.55)', borderRadius: 999, paddingHorizontal: 9, paddingVertical: 4 },
  pillT: { color: '#fff', fontSize: 11, fontWeight: '700' },
  wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  chip: { minHeight: 40, paddingHorizontal: 14, borderRadius: 99, borderWidth: 1.5, borderColor: C.line, justifyContent: 'center' },
  on: { borderColor: C.accText, backgroundColor: C.accSoft },
  t: { fontSize: 14, fontWeight: '600', color: C.ink },
  onT: { color: C.accText },
});
