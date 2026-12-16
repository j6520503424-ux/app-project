import { CUSTOMER_COPY, WelcomeScreen } from '@matgim/core';
import { router } from 'expo-router';

// 카카오·애플로 들어오면 알림 받을 번호부터 붙인다. 이미 번호가 있는 손님은 로그인 가드가 바로 앱으로 보낸다.
export default function Welcome() {
  return <WelcomeScreen copy={CUSTOMER_COPY} onPhone={() => router.push('/phone')} onDone={() => router.replace('/phone')} />;
}
