import Ionicons from '@expo/vector-icons/Ionicons';
import { colors, useBiz, useWide } from '@matgim/core';
import { Tabs } from 'expo-router';
import type { ColorValue } from 'react-native';

type Icon = keyof typeof Ionicons.glyphMap;
const icon = (name: Icon) =>
  function TabIcon({ color, size }: { color: ColorValue; size: number }) {
    return <Ionicons name={name} color={color as string} size={size} />;
  };

export default function TabsLayout() {
  const { bookings } = useBiz();
  const asks = bookings.filter((b) => b.status === 'requested').length;
  const wide = useWide();
  return (
    <Tabs
      // PC에서는 왼쪽 메뉴가 탭 역할을 한다.
      tabBar={wide ? () => null : undefined}
      screenOptions={{
        headerShown: false,
        tabBarActiveTintColor: colors.accText,
        tabBarInactiveTintColor: colors.mut,
        tabBarLabelStyle: { fontSize: 11, lineHeight: 15, fontWeight: '600' },
        tabBarStyle: { minHeight: 60 },
        sceneStyle: { backgroundColor: colors.bg },
      }}>
      <Tabs.Screen name="index" options={{ title: '맡은 일', tabBarIcon: icon('clipboard-outline') }} />
      <Tabs.Screen name="bookings" options={{ title: '예약', tabBarIcon: icon('calendar-outline'), tabBarBadge: asks || undefined }} />
      <Tabs.Screen name="settle" options={{ title: '정산', tabBarIcon: icon('wallet-outline') }} />
      <Tabs.Screen name="profile" options={{ title: '가게 꾸미기', tabBarIcon: icon('color-palette-outline') }} />
      <Tabs.Screen name="shop" options={{ title: '내 가게', tabBarIcon: icon('storefront-outline') }} />
      {/* PC 전용: 맡은 일 보드 (폰 탭에는 안 보임) */}
      <Tabs.Screen name="board" options={{ title: '맡은 일', href: null }} />
    </Tabs>
  );
}
