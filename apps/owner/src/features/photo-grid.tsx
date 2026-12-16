import { colors as C, type Photo } from '@matgim/core';
import { Image, Pressable, StyleSheet, Text, View } from 'react-native';

export function PhotoGrid({ photos, onAdd, addLabel }: { photos: Photo[]; onAdd?: () => void; addLabel?: string }) {
  return (
    <View style={s.grid}>
      {photos.map((p) => (
        <Image key={p.id} source={{ uri: p.uri }} style={s.ph} accessibilityLabel="찍은 사진" />
      ))}
      {onAdd ? (
        <Pressable onPress={onAdd} style={s.add} accessibilityRole="button" accessibilityLabel={addLabel ?? '사진 추가'}>
          <Text style={s.plus}>＋</Text>
          <Text style={s.addT}>{addLabel ?? '사진'}</Text>
        </Pressable>
      ) : null}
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
