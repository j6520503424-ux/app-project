import { ChatProvider, colors, createLocalChat, createSupabaseChat, createSupabaseMarket, digitsOnly, MarketProvider, Skeleton, useAuth, useMarket } from '@matgim/core';
import { Stack } from 'expo-router';
import { useMemo } from 'react';

import { useJobWatch } from '@/features/watch';

function Routes() {
  const { ready } = useMarket();
  useJobWatch();
  if (!ready) return <Skeleton />;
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
      <Stack.Screen name="chats" />
      <Stack.Screen name="chat/[shop]" />
    </Stack>
  );
}

export default function AppLayout() {
  const { user, auth } = useAuth();
  // 내 일·예약은 휴대폰 번호로 묶인다 (가게가 번호로 접수해도 내 앱에 뜬다). 서버는 82…로 주므로 010… 꼴로 맞춘다.
  const me = digitsOnly(user?.phone ?? '').replace(/^82/, '0') || '01000000000';
  // 실제 서버(Supabase)에 붙었으면 서버 데이터, 시연 모드면 시연 데이터
  const backend = useMemo(() => (auth.client ? createSupabaseMarket(auth.client) : undefined), [auth.client]);
  // 가게에 문의: 서버가 있으면 서버, 시연이면 폰 안
  const chat = useMemo(() => (auth.client ? createSupabaseChat(auth.client, 'customer') : createLocalChat({ side: 'customer', key: me })), [auth.client, me]);
  return (
    <MarketProvider me={me} backend={backend}>
      <ChatProvider side="customer" backend={chat}>
        <Routes />
      </ChatProvider>
    </MarketProvider>
  );
}
