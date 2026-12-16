import { colors as C, type Photo } from '@matgim/core';
import { Image, Pressable, StyleSheet, Text, View } from 'react-native';

import { useViewer } from '@/features/viewer';

/** 사진 묶음. 누르면 크게 보고 옆으로 넘긴다. */
export function PhotoGrid({ photos, onAdd, addLabel }: { photos: Photo[]; onAdd?: () => void; addLabel?: string }) {
  const viewer = useViewer();
  const uris = photos.map((p) => p.uri);
  return (
    <View style={s.grid}>
      {photos.map((p, i) => (
        <Pressable key={p.id} onPress={() => viewer.open(uris, i)} accessibilityRole="imagebutton" accessibilityLabel={`사진 ${i + 1} 크게 보기`}>
          <Image source={{ uri: p.uri }} style={s.ph} />
        </Pressable>
      ))}
      {onAdd ? (
        <Pressable onPress={onAdd} style={s.add} accessibilityRole="button" accessibilityLabel={addLabel ?? '사진 추가'}>
          <Text style={s.plus}>＋</Text>
          <Text style={s.addT}>{addLabel ?? '사진'}</Text>
        </Pressable>
      ) : null}
      {viewer.node}
    </View>
  );
}

const s = StyleSheet.create({
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  ph: { width: 96, height: 96, borderRadius: 12, backgroundColor: C.soft },
  add: { width: 96, height: 96, borderRadius: 12, borderWidth: 1.5, borderStyle: 'dashed', borderColor: '#c9cbd1', alignItems: 'center', justifyContent: 'center', gap: 2 },
  plus: { fontSize: 24, color: C.mut, lineHeight: 28 },
  addT: { fontSize: 12, color: C.mut },
});
