import { colors, createSupabaseMarket, digitsOnly, MarketProvider, useAuth, useMarket } from '@matgim/core';
import { Stack } from 'expo-router';
import { useMemo } from 'react';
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
      <Stack.Screen name="s/[id]" />
      <Stack.Screen name="book/[id]" />
      <Stack.Screen name="booking/[id]" />
      <Stack.Screen name="job/[id]" />
      <Stack.Screen name="extra/[id]" options={{ presentation: 'modal' }} />
      <Stack.Screen name="pay/[id]" />
      <Stack.Screen name="review/[id]" />
      <Stack.Screen name="refund/[id]" />
      <Stack.Screen name="points" />
      <Stack.Screen name="invite" />
      <Stack.Screen name="receipt/[id]" />
      <Stack.Screen name="my-reviews" />
      <Stack.Screen name="saved" />
      <Stack.Screen name="inbox" />
      <Stack.Screen name="review-report/[id]" />
      <Stack.Screen name="blocked" />
      <Stack.Screen name="quote/new" />
      <Stack.Screen name="quote/[id]" />
    </Stack>
  );
}

export default function AppLayout() {
  const { user, auth } = useAuth();
  // 내 일·예약은 휴대폰 번호로 묶인다 (가게가 번호로 접수해도 내 앱에 뜬다). 서버는 82…로 주므로 010… 꼴로 맞춘다.
  const me = digitsOnly(user?.phone ?? '').replace(/^82/, '0') || '01000000000';
  // 실제 서버(Supabase)에 붙었으면 서버 데이터, 시연 모드면 시연 데이터
  const backend = useMemo(() => (auth.client ? createSupabaseMarket(auth.client) : undefined), [auth.client]);
  return (
    <MarketProvider me={me} backend={backend}>
      <Routes />
    </MarketProvider>
  );
}
