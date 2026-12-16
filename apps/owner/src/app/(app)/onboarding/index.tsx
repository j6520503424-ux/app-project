import { Btn, Note, Screen, useAuth } from '@matgim/core';
import { router } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, Text } from 'react-native';

import { IndustryPicker, validate } from '@/features/shop-form';
import { Steps } from '@/features/steps';
import { useDraft } from '@/features/draft';

export default function PickIndustry() {
  const { d, set } = useDraft();
  const { auth } = useAuth();
  const [err, setErr] = useState('');
  const next = () => {
    const e = validate(d, ['industry']);
    if (e.industry) return setErr(e.industry);
    router.push('/onboarding/info');
  };
  return (
    <Screen
      title="가게 등록"
      right={<Text style={s.out} onPress={() => auth.signOut()} accessibilityRole="button">로그아웃</Text>}
      footer={<Btn label="다음" onPress={next} />}>
      <Steps now={0} />
      <Text style={s.h}>어떤 가게인가요?</Text>
      <Text style={s.sub}>업종에 맞춰 진행 단계와 사진 찍을 곳이 정해져요. 나중에 바꿀 수 있어요.</Text>
      <IndustryPicker d={d} set={(p) => { setErr(''); set(p); }} errors={{}} />
      {err ? <Note tone="err">{err}</Note> : null}
    </Screen>
  );
}

const s = StyleSheet.create({
  h: { fontSize: 24, fontWeight: '800', color: '#17181c', letterSpacing: -0.5, marginTop: 4 },
  sub: { fontSize: 15, color: '#5d6068', lineHeight: 22 },
  out: { fontSize: 14, color: '#5d6068', padding: 6 },
});
