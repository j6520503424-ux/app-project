import { Btn, Note, Screen, useBiz } from '@matgim/core';
import { router } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, Text } from 'react-native';

import { run } from '@/features/notify';
import { BizFields, clearFor, validate, type Errors } from '@/features/shop-form';
import { Steps } from '@/features/steps';
import { useDraft } from '@/features/draft';

export default function ShopBiz() {
  const { d, set } = useDraft();
  const { saveShop } = useBiz();
  const [errors, setErrors] = useState<Errors>({});
  const [busy, setBusy] = useState(false);
  const save = async () => {
    const e = validate(d, ['industry', 'info', 'biz']);
    setErrors(e);
    if (Object.keys(e).length) return;
    setBusy(true);
    // 저장되면 등록 화면이 닫히고 '오늘 맡은 일'로 넘어간다.
    const ok = await run(() => saveShop(d));
    if (!ok) setBusy(false);
  };
  return (
    <Screen
      title="가게 등록"
      onBack={() => router.back()}
      footer={
        <>
          <Btn label="등록 마치기" onPress={save} busy={busy} />
          <Note>입점비·월 사용료는 없어요. 맡김으로 결제된 금액에서만 수수료(기본 5%, 카드 수수료 포함)를 받아요.</Note>
        </>
      }>
      <Steps now={2} />
      <Text style={s.h}>사업자·정산 정보</Text>
      <BizFields d={d} set={(p) => { set(p); setErrors((e) => clearFor(e, p)); }} errors={errors} />
    </Screen>
  );
}

const s = StyleSheet.create({ h: { fontSize: 24, fontWeight: '800', color: '#17181c', letterSpacing: -0.5, marginTop: 4 } });
