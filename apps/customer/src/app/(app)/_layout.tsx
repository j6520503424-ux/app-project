import { colors, digitsOnly, MarketProvider, useAuth, useMarket } from '@matgim/core';
import { Stack } from 'expo-router';
import { ActivityIndicator, View } from 'react-native';

function Routes() {
  const { ready } = useMarket();
  if (!ready)
    return (
      <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center' }}>
        <ActivityIndicator color={colors.accText} />
      </View>
    );
  return (
    <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: colors.bg } }}>
      <Stack.Screen name="(tabs)" />
      <Stack.Screen name="region" options={{ presentation: 'modal' }} />
      <Stack.Screen name="shop/[id]" />
      <Stack.Screen name="book/[id]" />
      <Stack.Screen name="booking/[id]" />
      <Stack.Screen name="job/[id]" />
      <Stack.Screen name="extra/[id]" options={{ presentation: 'modal' }} />
      <Stack.Screen name="pay/[id]" />
      <Stack.Screen name="review/[id]" />
      <Stack.Screen name="points" />
      <Stack.Screen name="invite" />
      <Stack.Screen name="receipt/[id]" />
      <Stack.Screen name="my-reviews" />
      <Stack.Screen name="saved" />
      <Stack.Screen name="inbox" />
    </Stack>
  );
}

export default function AppLayout() {
  const { user } = useAuth();
  // 내 일·예약은 휴대폰 번호로 묶인다 (가게가 번호로 접수해도 내 앱에 뜬다).
  const me = digitsOnly(user?.phone ?? '') || '01000000000';
  return (
    <MarketProvider me={me}>
      <Routes />
    </MarketProvider>
  );
}
