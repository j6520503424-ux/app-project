import { Btn, Note, Screen, ShopView, useBiz } from '@matgim/core';
import { router } from 'expo-router';

/** 손님이 예약할 때 보는 가게 화면을 그대로 보여 준다. */
export default function Preview() {
  const { shop, profile, stats } = useBiz();
  if (!shop) return null;
  return (
    <Screen title="손님 화면 미리보기" onBack={() => router.back()} footer={<Btn label="가게 링크 · QR 보내기" onPress={() => router.push('/qr')} />}>
      <Note>별점·후기는 맡김 결제 뒤 손님이 남긴 것만 보여요.</Note>
      <ShopView shop={shop} profile={profile} reviews={stats.reviews} />
    </Screen>
  );
}
