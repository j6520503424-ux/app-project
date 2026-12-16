import { BizProvider, colors, createLocalBizStore, DEMO_KITS, demoSeed, useAuth, useBiz, useWide, type DemoPhotos, type IndustryId } from '@matgim/core';
import { Stack } from 'expo-router';
import { ActivityIndicator, Platform, View } from 'react-native';

import { Sidebar } from '@/features/desk/sidebar';

// EXPO_PUBLIC_DEMO_SEED=1 (시연 페이지 빌드)이면 가게 등록을 건너뛰고 예시 가게·맡은 일로 시작한다.
// 웹 시연판에서는 public/demo 의 사진을 쓴다 (앱에서는 그림으로 대신).
function demoPhotos(industry: IndustryId = 'carwash'): DemoPhotos | undefined {
  if (Platform.OS !== 'web') return undefined;
  const base = ((globalThis as { __MB?: string }).__MB ?? '') + '/demo/';
  if (industry !== 'carwash') {
    // 다른 업종: public/demo/<업종>/ 의 대표 사진 1 · 작업 사진 3 · 맡을 때 1 · 끝난 뒤 1
    const u = (n: string) => `${base}${industry}/${n}.jpg`;
    return {
      cover: u('cover'),
      gallery: DEMO_KITS[industry].gallery.map((caption, i) => ({ uri: u(`g${i + 1}`), caption })),
      front: u('before'),
      after: u('after'),
    };
  }
  const u = (n: string) => `${base}${n}.jpg`;
  return {
    cover: u('cover'),
    logo: u('logo'),
    gallery: [
      { uri: u('g-foam'), caption: '거품 손세차' },
      { uri: u('g-coating'), caption: '유리막 코팅 후' },
      { uri: u('g-interior'), caption: '실내 청소' },
      { uri: u('g-wheel'), caption: '휠 철분 제거' },
      { uri: u('g-after'), caption: '디테일링 완료' },
      { uri: u('g-lounge'), caption: '대기 공간' },
    ],
    front: u('job-front'),
    scratch: u('job-scratch'),
    after: u('job-after'),
    hood: u('ex-hood'),
    seat: u('ex-seat'),
  };
}
const store = createLocalBizStore({
  seed: process.env.EXPO_PUBLIC_DEMO_SEED === '1' ? (id, industry) => demoSeed(id, demoPhotos(industry), industry) : undefined,
});

function Routes() {
  const { ready, shop } = useBiz();
  const wide = useWide();
  if (!ready)
    return (
      <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center' }}>
        <ActivityIndicator color={colors.accText} />
      </View>
    );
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
        <Stack.Screen name="demo-industry" />
      </Stack.Protected>
    </Stack>
  );
  // PC: 왼쪽 메뉴 + 오른쪽 화면. 상세 화면으로 들어가도 메뉴는 그대로 있다.
  if (wide && has)
    return (
      <View style={{ flex: 1, flexDirection: 'row', backgroundColor: colors.bg }}>
        <Sidebar />
        <View style={{ flex: 1 }}>{stack}</View>
      </View>
    );
  return stack;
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
