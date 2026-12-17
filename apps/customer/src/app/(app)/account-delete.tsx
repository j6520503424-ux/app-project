import { DeleteAccountScreen } from '@matgim/core';
import { router } from 'expo-router';

export default function AccountDelete() {
  return <DeleteAccountScreen onClose={() => (router.canGoBack() ? router.back() : router.replace('/'))} />;
}
