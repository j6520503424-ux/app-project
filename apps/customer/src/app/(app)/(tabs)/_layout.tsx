import Ionicons from '@expo/vector-icons/Ionicons';
import { colors, pendingExtra, useMarket } from '@matgim/core';
import { Tabs } from 'expo-router';
import type { ColorValue } from 'react-native';

type Icon = keyof typeof Ionicons.glyphMap;
const icon = (name: Icon) =>
  function TabIcon({ color, size }: { color: ColorValue; size: number }) {
    return <Ionicons name={name} color={color as string} size={size} />;
  };

export default function TabsLayout() {
  const { jobs, bookings } = useMarket();
  // 내가 답해야 하는 것: 추가 작업 동의 · 결제 · 바뀐 예약 시간
  const act = jobs.filter((j) => pendingExtra(j) || j.stage === 3).length;
  const ask = bookings.filter((b) => b.status === 'proposed').length;
  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        tabBarActiveTintColor: colors.accText,
        tabBarInactiveTintColor: colors.mut,
        tabBarLabelStyle: { fontSize: 11, lineHeight: 15, fontWeight: '600' },
        tabBarStyle: { minHeight: 60 },
        sceneStyle: { backgroundColor: colors.bg },
      }}>
      <Tabs.Screen name="index" options={{ title: '홈', tabBarIcon: icon('home-outline') }} />
      <Tabs.Screen name="find" options={{ title: '가게 찾기', tabBarIcon: icon('search-outline') }} />
      <Tabs.Screen name="jobs" options={{ title: '맡긴 일', tabBarIcon: icon('receipt-outline'), tabBarBadge: act || undefined }} />
      <Tabs.Screen name="bookings" options={{ title: '예약', tabBarIcon: icon('calendar-outline'), tabBarBadge: ask || undefined }} />
      <Tabs.Screen name="me" options={{ title: '내 정보', tabBarIcon: icon('person-outline') }} />
    </Tabs>
  );
}
