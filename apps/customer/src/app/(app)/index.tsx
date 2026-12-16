import { HomePlaceholder } from '@matgim/core';

export default function Home() {
  return (
    <HomePlaceholder
      title="맡긴 일"
      empty="아직 맡긴 일이 없어요"
      hint="가게에서 QR을 찍거나 받은 링크를 열면 여기에 진행 상황이 떠요."
    />
  );
}
