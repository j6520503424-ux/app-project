import { PhoneScreen, useAuth } from '@matgim/core';
import { router } from 'expo-router';

export default function Phone() {
  const { auth, needsPhone } = useAuth();
  return (
    <PhoneScreen
      onCode={() => router.push('/code')}
      onOpenDoc={(id) => router.push({ pathname: '/doc/[id]', params: { id } })}
      // 번호 연결 단계에서 뒤로 가면 로그인을 취소한다.
      onBack={needsPhone ? () => auth.signOut() : router.canGoBack() ? () => router.back() : undefined}
    />
  );
}
