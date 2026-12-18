import { useEffect, useState } from 'react';
import { Animated, Platform, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

/** 처음 불러오는 동안: 빙글 도는 표시 대신 화면 모양을 흐리게 먼저 보여 준다 */
export function Skeleton() {
  const [a] = useState(() => new Animated.Value(0.45));
  useEffect(() => {
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(a, { toValue: 1, duration: 650, useNativeDriver: Platform.OS !== 'web' }),
        Animated.timing(a, { toValue: 0.45, duration: 650, useNativeDriver: Platform.OS !== 'web' }),
      ]),
    );
    loop.start();
    return () => loop.stop();
  }, [a]);
  const B = (st: object) => <Animated.View style={[s.b, st, { opacity: a }]} />;
  return (
    <SafeAreaView style={s.safe} accessibilityLabel="불러오는 중" accessibilityRole="progressbar">
      <View style={s.wrap}>
        {B({ width: 120, height: 26, borderRadius: 8 })}
        {B({ width: '100%', height: 120, borderRadius: 18, marginTop: 18 })}
        <View style={s.row}>
          {B({ flex: 1, height: 64, borderRadius: 14 })}
          {B({ flex: 1, height: 64, borderRadius: 14 })}
        </View>
        {B({ width: 90, height: 18, marginTop: 22 })}
        {[0, 1, 2].map((i) => (
          <View key={i} style={s.item}>
            {B({ width: 56, height: 56, borderRadius: 14 })}
            <View style={{ flex: 1, gap: 8 }}>
              {B({ width: '70%', height: 14 })}
              {B({ width: '45%', height: 12 })}
            </View>
          </View>
        ))}
      </View>
    </SafeAreaView>
  );
}

const s = StyleSheet.create({
  safe: { flex: 1, backgroundColor: '#fff' },
  wrap: { padding: 20, gap: 0, maxWidth: 760, width: '100%', alignSelf: 'center' },
  b: { backgroundColor: '#eceef1', borderRadius: 6 },
  row: { flexDirection: 'row', gap: 10, marginTop: 12 },
  item: { flexDirection: 'row', alignItems: 'center', gap: 12, marginTop: 16 },
});
