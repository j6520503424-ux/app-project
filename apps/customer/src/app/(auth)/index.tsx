import { CUSTOMER_COPY, WelcomeScreen } from '@matgim/core';
import { router } from 'expo-router';

export default function Welcome() {
  return <WelcomeScreen copy={CUSTOMER_COPY} onPhone={() => router.push('/phone')} onDone={() => router.replace('/')} />;
}
