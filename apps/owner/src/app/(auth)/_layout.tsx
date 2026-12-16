import { colors, useAuth } from '@matgim/core';
import { Stack } from 'expo-router';

export default function AuthLayout() {
  const { needsPhone } = useAuth();
  return (
    // 카카오·애플로 들어왔는데 번호가 없으면 번호 연결부터.
    <Stack
      screenOptions={{ headerShown: false, contentStyle: { backgroundColor: colors.bg } }}
    >
      <Stack.Protected guard={!needsPhone}>
        <Stack.Screen name="index" />
      </Stack.Protected>
      <Stack.Screen name="phone" />
      <Stack.Screen name="code" />
    </Stack>
  );
}
