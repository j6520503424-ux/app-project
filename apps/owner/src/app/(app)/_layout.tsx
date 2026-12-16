import { BizProvider, colors, createLocalBizStore, demoSeed, useAuth, useBiz } from '@matgim/core';
import { Stack } from 'expo-router';
import { ActivityIndicator, View } from 'react-native';

// EXPO_PUBLIC_DEMO_SEED=1 (시연 페이지 빌드)이면 가게 등록을 건너뛰고 예시 가게·맡은 일로 시작한다.
const store = createLocalBizStore({ seed: process.env.EXPO_PUBLIC_DEMO_SEED === '1' ? demoSeed : undefined });

function Routes() {
  const { ready, shop } = useBiz();
  if (!ready)
    return (
      <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center' }}>
        <ActivityIndicator color={colors.accText} />
      </View>
    );
  const has = !!shop;
  return (
    <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: colors.bg } }}>
      {/* 가게 등록 전에는 등록 화면만, 등록 뒤에는 운영 화면만 열린다. */}
      <Stack.Protected guard={!has}>
        <Stack.Screen name="onboarding" />
      </Stack.Protected>
      <Stack.Protected guard={has}>
        <Stack.Screen name="(tabs)" />
        <Stack.Screen name="job/new" />
        <Stack.Screen name="job/[id]" />
        <Stack.Screen name="job/extra" options={{ presentation: 'modal' }} />
        <Stack.Screen name="qr" />
        <Stack.Screen name="shop-edit" />
      </Stack.Protected>
    </Stack>
  );
}

export default function AppLayout() {
  const { user } = useAuth();
  if (!user) return null;
  return (
    <BizProvider ownerId={user.id} store={store}>
      <Routes />
    </BizProvider>
  );
}
