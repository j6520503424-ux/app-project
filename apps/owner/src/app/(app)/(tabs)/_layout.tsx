import Ionicons from '@expo/vector-icons/Ionicons';
import { colors } from '@matgim/core';
import { Tabs } from 'expo-router';
import type { ColorValue } from 'react-native';

type Icon = keyof typeof Ionicons.glyphMap;
const icon = (name: Icon) =>
  function TabIcon({ color, size }: { color: ColorValue; size: number }) {
    return <Ionicons name={name} color={color as string} size={size} />;
  };

export default function TabsLayout() {
  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        tabBarActiveTintColor: colors.accText,
        tabBarInactiveTintColor: colors.mut,
        tabBarLabelStyle: { fontSize: 12, lineHeight: 16, fontWeight: '600' },
        tabBarStyle: { minHeight: 60 },
        sceneStyle: { backgroundColor: colors.bg },
      }}>
      <Tabs.Screen name="index" options={{ title: '오늘 맡은 일', tabBarIcon: icon('clipboard-outline') }} />
      <Tabs.Screen name="settle" options={{ title: '정산', tabBarIcon: icon('wallet-outline') }} />
      <Tabs.Screen name="shop" options={{ title: '내 가게', tabBarIcon: icon('storefront-outline') }} />
    </Tabs>
  );
}
