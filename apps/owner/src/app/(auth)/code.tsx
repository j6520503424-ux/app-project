import { CodeScreen } from '@matgim/core';
import { router } from 'expo-router';

export default function Code() {
  return <CodeScreen onDone={() => router.replace('/')} onBack={() => router.back()} />;
}
