import 'react-native-url-polyfill/auto';

import { AuthProvider, colors, createAuth, CUSTOMER_CONSENTS, setWideLayout, useAuth } from '@matgim/core';
import * as Linking from 'expo-linking';
import { router, Stack } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { useEffect, useRef } from 'react';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { ToastHost } from '@/features/toast';

SplashScreen.preventAutoHideAsync().catch(() => {});
// 손님 앱은 PC에서도 폰 화면 그대로 쓴다.
setWideLayout(false);

// 키가 없거나 EXPO_PUBLIC_AUTH_MODE=demo 이면 시연 모드(인증번호 123456)로 돈다.
const auth = createAuth('customer', {
  url: process.env.EXPO_PUBLIC_SUPABASE_URL,
  anonKey: process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY,
  mode: process.env.EXPO_PUBLIC_AUTH_MODE,
  skipLogin: process.env.EXPO_PUBLIC_DEMO_SEED,
});

function Routes() {
  const { user, needsPhone, ready } = useAuth();
  useEffect(() => {
    if (ready) SplashScreen.hideAsync().catch(() => {});
  }, [ready]);
  const signedIn = !!user && !needsPhone;
  // 가게 QR(…/s/가게id)로 열었는데 로그인 전이면, 로그인한 뒤 그 화면으로 보낸다
  const url = Linking.useLinkingURL();
  const pending = useRef<string | null>(null);
  const seen = useRef<string | null>(null);
  useEffect(() => {
    // 이미 로그인돼 있으면 expo-router가 바로 그 화면을 연다
    if (!url || !ready || signedIn || seen.current === url) return;
    seen.current = url;
    const { path, queryParams } = Linking.parse(url);
    const m = /^\/?s\/([0-9a-f-]{36}|[A-Za-z0-9_-]{4,64})\/?$/.exec(path ?? '');
    if (m) pending.current = `/s/${m[1]}${queryParams?.now === '1' ? '?now=1' : ''}`;
  }, [url, ready, signedIn]);
  useEffect(() => {
    if (!ready || !signedIn || !pending.current) return;
    const to = pending.current;
    pending.current = null;
    // (app) 화면이 먼저 올라온 뒤에 옮긴다
    setTimeout(() => router.push(to as never), 0);
  }, [ready, signedIn]);
  if (!ready) return null;
  return (
    <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: colors.bg } }}>
      <Stack.Protected guard={!signedIn}>
        <Stack.Screen name="(auth)" />
      </Stack.Protected>
      <Stack.Protected guard={signedIn}>
        <Stack.Screen name="(app)" />
      </Stack.Protected>
      <Stack.Screen name="doc/[id]" options={{ presentation: 'modal' }} />
    </Stack>
  );
}

export default function RootLayout() {
  return (
    <SafeAreaProvider>
      <AuthProvider role="customer" auth={auth} consentItems={CUSTOMER_CONSENTS}>
        <StatusBar style="dark" />
        <Routes />
        <ToastHost />
      </AuthProvider>
    </SafeAreaProvider>
  );
}
