import { DocScreen } from '@matgim/core';
import { router, useLocalSearchParams } from 'expo-router';

export default function Doc() {
  const { id } = useLocalSearchParams<{ id: string }>();
  return <DocScreen id={id} onClose={() => router.back()} />;
}
