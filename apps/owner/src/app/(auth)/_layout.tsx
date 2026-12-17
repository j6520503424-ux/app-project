import { colors, useAuth } from '@matgim/core';
import { Stack } from 'expo-router';
import { Platform, StyleSheet, useWindowDimensions, View } from 'react-native';

export default function AuthLayout() {
  const { needsPhone } = useAuth();
  const { width, height } = useWindowDimensions();
  const stack = (
    // 카카오·애플로 들어왔는데 번호가 없으면 번호 연결부터.
    <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: colors.bg } }}>
      <Stack.Protected guard={!needsPhone}>
        <Stack.Screen name="index" />
      </Stack.Protected>
      <Stack.Screen name="phone" />
      <Stack.Screen name="code" />
    </Stack>
  );
  // PC(matgim.app/owner)에서는 로그인 화면을 가운데 카드로 모은다
  if (Platform.OS !== 'web' || width < 720) return stack;
  return (
    <View style={s.bg}>
      <View style={[s.card, { height: Math.min(820, height - 48) }]}>{stack}</View>
    </View>
  );
}

const s = StyleSheet.create({
  bg: { flex: 1, backgroundColor: '#eef0f3', alignItems: 'center', justifyContent: 'center', padding: 24 },
  card: { width: 440, borderRadius: 24, overflow: 'hidden', backgroundColor: colors.bg, boxShadow: '0 8px 30px rgba(0,0,0,0.08)' },
});
