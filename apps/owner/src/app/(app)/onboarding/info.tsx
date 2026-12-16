import { Btn, Screen } from '@matgim/core';
import { router } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, Text } from 'react-native';

import { InfoFields, clearFor, validate, type Errors } from '@/features/shop-form';
import { Steps } from '@/features/steps';
import { useDraft } from '@/features/draft';

export default function ShopInfo() {
  const { d, set } = useDraft();
  const [errors, setErrors] = useState<Errors>({});
  const next = () => {
    const e = validate(d, ['info']);
    setErrors(e);
    if (!Object.keys(e).length) router.push('/onboarding/biz');
  };
  return (
    <Screen title="가게 등록" onBack={() => router.back()} footer={<Btn label="다음" onPress={next} />}>
      <Steps now={1} />
      <Text style={s.h}>손님에게 보일 가게 정보</Text>
      <InfoFields d={d} set={(p) => { set(p); setErrors((e) => clearFor(e, p)); }} errors={errors} />
    </Screen>
  );
}

const s = StyleSheet.create({ h: { fontSize: 24, fontWeight: '800', color: '#17181c', letterSpacing: -0.5, marginTop: 4 } });
