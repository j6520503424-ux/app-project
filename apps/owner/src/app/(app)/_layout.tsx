import { BizProvider, ChatProvider, colors, createLocalBizStore, createLocalChat, createSupabaseChat, createSupabaseBizStore, demoPhotoSet, demoSeed, Skeleton, useAuth, useBiz, useWide, type BizStore } from '@matgim/core';
import { Stack } from 'expo-router';
import { useMemo } from 'react';
import { View } from 'react-native';

import { Sidebar } from '@/features/desk/sidebar';
import { useShopWatch } from '@/features/watch';

// EXPO_PUBLIC_DEMO_SEED=1 (시연 페이지 빌드)이면 가게 등록을 건너뛰고 예시 가게·맡은 일로 시작한다.
// 웹 시연판에서는 public/demo 의 사진을 쓴다 (앱에서는 그림으로 대신).
const demoPhotos = demoPhotoSet;
const localStore = createLocalBizStore({
  seed: process.env.EXPO_PUBLIC_DEMO_SEED === '1' ? (id, industry) => demoSeed(id, demoPhotos(industry), industry) : undefined,
});


function Routes() {
  const { ready, shop } = useBiz();
  const { auth } = useAuth();
  const wide = useWide();
  useShopWatch();
  // 가게에 문의(문의함): 서버가 있으면 서버, 시연이면 폰 안 (예시 손님 문의 세 개)
  const shopId = shop?.id;
  const shopName = shop?.name ?? '';
  const chat = useMemo(
    () => (auth.client ? createSupabaseChat(auth.client, 'owner') : createLocalChat({ side: 'owner', key: shopId ?? 'none', shop: shopId ? { id: shopId, name: shopName } : undefined })),
    // 가게 이름이 바뀌어도 시연 대화를 새로 만들지 않는다
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [auth.client, shopId],
  );
  if (!ready) return <Skeleton />;
  const has = !!shop;
  const stack = (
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
        <Stack.Screen name="booking/[id]" />
        <Stack.Screen name="booking-settings" />
        <Stack.Screen name="booking-block" />
        <Stack.Screen name="booking-history" />
        <Stack.Screen name="walkin" />
        <Stack.Screen name="profile/intro" />
        <Stack.Screen name="profile/menu" />
        <Stack.Screen name="profile/hours" />
        <Stack.Screen name="profile/preview" />
        <Stack.Screen name="review/[id]" />
        <Stack.Screen name="inbox" />
        <Stack.Screen name="customers" />
        <Stack.Screen name="customer/[phone]" />
        <Stack.Screen name="demo-industry" />
        <Stack.Screen name="quotes" />
        <Stack.Screen name="quote/[id]" />
        <Stack.Screen name="chats" />
        <Stack.Screen name="chat/[id]" />
      </Stack.Protected>
    </Stack>
  );
  // PC: 왼쪽 메뉴 + 오른쪽 화면. 상세 화면으로 들어가도 메뉴는 그대로 있다.
  if (!has) return stack;
  return (
    <ChatProvider side="owner" backend={chat}>
      {wide ? (
        <View style={{ flex: 1, flexDirection: 'row', backgroundColor: colors.bg }}>
          <Sidebar />
          <View style={{ flex: 1 }}>{stack}</View>
        </View>
      ) : (
        stack
      )}
    </ChatProvider>
  );
}

export default function AppLayout() {
  const { user, auth } = useAuth();
  // 실제 서버(Supabase)에 붙었으면 서버 저장소, 시연 모드면 폰 안 저장소
  const store = useMemo<BizStore>(() => (auth.client ? createSupabaseBizStore(auth.client) : localStore), [auth.client]);
  if (!user) return null;
  return (
    <BizProvider ownerId={user.id} store={store}>
      <Routes />
    </BizProvider>
  );
}
