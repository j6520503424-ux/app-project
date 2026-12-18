import 'react-native-url-polyfill/auto';

import { AuthProvider, colors, createAuth, OWNER_CONSENTS, ToastHost, useAuth } from '@matgim/core';
import { Stack } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { useEffect } from 'react';
import { SafeAreaProvider } from 'react-native-safe-area-context';

SplashScreen.preventAutoHideAsync().catch(() => {});

// 키가 없거나 EXPO_PUBLIC_AUTH_MODE=demo 이면 시연 모드(인증번호 123456)로 돈다.
const auth = createAuth('owner', {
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
  if (!ready) return null;
  const signedIn = !!user && !needsPhone;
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
      <AuthProvider role="owner" auth={auth} consentItems={OWNER_CONSENTS}>
        <StatusBar style="dark" />
        <Routes />
        <ToastHost />
      </AuthProvider>
    </SafeAreaProvider>
  );
}
