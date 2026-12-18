import { Btn, H, Screen, useBiz } from '@matgim/core';
import { router } from 'expo-router';
import { useState } from 'react';

import { run, toast } from '@/features/notify';
import { BizFields, clearFor, IndustryPicker, InfoFields, validate, type Errors, type ShopDraft } from '@/features/shop-form';

export default function ShopEdit() {
  const { shop, saveShop } = useBiz();
  const [d, setD] = useState<ShopDraft | null>(() => (shop ? { ...shop, bankAccount: { ...shop.bankAccount } } : null));
  const [errors, setErrors] = useState<Errors>({});
  const [busy, setBusy] = useState(false);
  if (!d) return null;
  const set = (p: Partial<ShopDraft>) => {
    setD({ ...d, ...p });
    setErrors((e) => clearFor(e, p));
  };
  const save = async () => {
    const e = validate(d, ['industry', 'info', 'biz']);
    setErrors(e);
    if (Object.keys(e).length) return;
    setBusy(true);
    const { industry, name, phone, address, addressDetail, bizNo, ownerName, bankAccount } = d;
    const ok = await run(() => saveShop({ industry, name, phone, address, addressDetail, bizNo, ownerName, bankAccount }));
    setBusy(false);
    if (!ok) return;
    toast('가게 정보를 저장했어요');
    router.back();
  };
  return (
    <Screen title="가게 정보 고치기" onBack={() => router.back()} footer={<Btn label="저장" onPress={save} busy={busy} />}>
      <H>업종</H>
      <IndustryPicker d={d} set={set} errors={errors} />
      <H>가게 정보</H>
      <InfoFields d={d} set={set} errors={errors} />
      <H>사업자·정산</H>
      <BizFields d={d} set={set} errors={errors} />
    </Screen>
  );
}
