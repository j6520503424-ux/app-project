import { Btn, colors as C, Field, H, MAX, Note, Screen, TAG_OPTIONS, useBiz } from '@matgim/core';
import { router } from 'expo-router';
import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { run } from '@/features/notify';

export default function Intro() {
  const { profile, saveProfile, shop } = useBiz();
  const [intro, setIntro] = useState(profile.intro);
  const [tags, setTags] = useState(profile.tags);
  const [notice, setNotice] = useState(profile.notice);
  const [busy, setBusy] = useState(false);
  const toggle = (t: string) => setTags(tags.includes(t) ? tags.filter((x) => x !== t) : tags.length < MAX.tags ? [...tags, t] : tags);
  return (
    <Screen
      title="소개 · 특징 · 공지"
      onBack={() => router.back()}
      footer={
        <Btn
          label="저장"
          busy={busy}
          onPress={async () => {
            setBusy(true);
            const ok = await run(() => saveProfile({ intro: intro.trim(), tags, notice: notice.trim() }));
            setBusy(false);
            if (ok) router.back();
          }}
        />
      }>
      <Field
        label="가게 소개"
        value={intro}
        onChangeText={(v) => setIntro(v.slice(0, MAX.intro))}
        multiline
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
  wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  chip: { minHeight: 40, paddingHorizontal: 14, borderRadius: 99, borderWidth: 1.5, borderColor: C.line, justifyContent: 'center' },
  on: { borderColor: C.accText, backgroundColor: C.accSoft },
  t: { fontSize: 14, fontWeight: '600', color: C.ink },
  onT: { color: C.accText },
});
