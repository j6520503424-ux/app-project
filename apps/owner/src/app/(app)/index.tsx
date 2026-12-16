import { HomePlaceholder } from '@matgim/core';

export default function Home() {
  return (
    <HomePlaceholder
      title="오늘 맡은 일"
      empty="가게 등록부터 해요"
      hint="사업자 정보와 정산 계좌를 넣으면 손님용 QR이 바로 나와요."
    />
  );
}
