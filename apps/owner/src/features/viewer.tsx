import Ionicons from '@expo/vector-icons/Ionicons';
import { useState, type ReactNode } from 'react';
import { Image, Modal, Pressable, ScrollView, StyleSheet, Text, useWindowDimensions, View } from 'react-native';

/** 사진 크게 보기: 검은 화면에 한 장씩, 옆으로 넘기기 */
export function useViewer(): { open: (uris: string[], at?: number) => void; node: ReactNode } {
  const [st, setSt] = useState<{ uris: string[]; at: number } | null>(null);
  const [page, setPage] = useState(0);
  const { width, height } = useWindowDimensions();
  const w = Math.min(width, 480);
  const open = (uris: string[], at = 0) => {
    if (!uris.length) return;
    setSt({ uris, at });
    setPage(at);
  };
  const node = (
    <Modal visible={!!st} transparent animationType="fade" onRequestClose={() => setSt(null)}>
      <View style={[s.bg, { width, height }]}>
        <View style={[s.wrap, { width: w }]}>
          <View style={s.top}>
            <Text style={s.count}>{st ? `${page + 1} / ${st.uris.length}` : ''}</Text>
            <Pressable onPress={() => setSt(null)} hitSlop={12} style={s.close} accessibilityRole="button" accessibilityLabel="사진 닫기">
              <Ionicons name="close" size={26} color="#fff" />
            </Pressable>
          </View>
          {st ? (
            <ScrollView
              horizontal
              style={{ flexGrow: 0, width: w }}
              pagingEnabled
              showsHorizontalScrollIndicator={false}
              contentOffset={{ x: st.at * w, y: 0 }}
              onMomentumScrollEnd={(e) => setPage(Math.round(e.nativeEvent.contentOffset.x / w))}
              onScroll={(e) => setPage(Math.round(e.nativeEvent.contentOffset.x / w))}
              scrollEventThrottle={64}>
              {st.uris.map((u, i) => (
                <View key={u + i} style={{ width: w, height: Math.min(height - 140, w * 1.4), justifyContent: 'center' }}>
                  <Image source={{ uri: u }} style={s.img} resizeMode="contain" accessibilityLabel={`사진 ${i + 1}`} />
                </View>
              ))}
            </ScrollView>
          ) : null}
          {st && st.uris.length > 1 ? (
            <View style={s.dots}>
              {st.uris.map((u, i) => (
                <View key={u + i} style={[s.dot, i === page && s.dotOn]} />
              ))}
            </View>
          ) : null}
        </View>
      </View>
    </Modal>
  );
  return { open, node };
}

const s = StyleSheet.create({
  bg: { position: 'absolute', left: 0, top: 0, backgroundColor: '#000', alignItems: 'center', justifyContent: 'center' },
  wrap: { flex: 1, alignSelf: 'stretch', alignItems: 'center', justifyContent: 'center' },
  top: { position: 'absolute', top: 16, left: 16, right: 16, flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', zIndex: 2 },
  count: { color: '#fff', fontSize: 15, fontWeight: '700' },
  close: { width: 40, height: 40, alignItems: 'center', justifyContent: 'center' },
  img: { width: '100%', height: '100%' },
  dots: { flexDirection: 'row', justifyContent: 'center', gap: 6, position: 'absolute', bottom: 28, left: 0, right: 0 },
  dot: { width: 6, height: 6, borderRadius: 3, backgroundColor: 'rgba(255,255,255,0.35)' },
  dotOn: { backgroundColor: '#fff', width: 16 },
});
