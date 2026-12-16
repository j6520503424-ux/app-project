import { colors } from '@matgim/core';
import { Stack } from 'expo-router';

import { DraftProvider } from '@/features/draft';

export default function OnboardingLayout() {
  return (
    <DraftProvider>
      <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: colors.bg } }} />
    </DraftProvider>
  );
}
