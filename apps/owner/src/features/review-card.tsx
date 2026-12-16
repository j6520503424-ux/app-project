import Ionicons from '@expo/vector-icons/Ionicons';
import { colors as C, maskKrPhone, type Review } from '@matgim/core';
import { Image, Pressable, StyleSheet, Text, View } from 'react-native';

import { useViewer } from '@/features/viewer';

export function Stars({ n, size = 14 }: { n: number; size?: number }) {
  return (
    <View style={{ flexDirection: 'row', gap: 1 }} accessibilityLabel={`별 ${n}개`}>
      {[1, 2, 3, 4, 5].map((i) => (
        <Ionicons key={i} name={i <= Math.round(n) ? 'star' : 'star-outline'} size={size} color={i <= Math.round(n) ? '#f59f00' : '#d0d2d7'} />
      ))}
    </View>
  );
}

export const shortDate = (s: string) => {
  const d = new Date(s);
  return `${d.getMonth() + 1}.${d.getDate()}`;
};

/** 후기 한 건. onPress가 있으면 눌러서 답글 화면으로. full이면 글을 자르지 않는다. */
export function ReviewCard({ r, onPress, full }: { r: Review; onPress?: () => void; full?: boolean }) {
  const viewer = useViewer();
  const body = (
    <>
      <View style={s.top}>
        <Stars n={r.rating} />
        <Text style={s.svc} numberOfLines={1}>
          {r.service}
        </Text>
        <Text style={s.date}>{shortDate(r.createdAt)}</Text>
      </View>
      <Text style={s.who}>{`${maskKrPhone(r.customerPhone)} 손님 · 맡김 결제 후기`}</Text>
      {r.text ? (
        <Text style={s.text} numberOfLines={full ? undefined : 3}>
          {r.text}
        </Text>
      ) : null}
      {r.photos.length ? (
        <View style={s.photos}>
          {r.photos.map((u, i) =>
            full ? (
              <Pressable key={i} onPress={() => viewer.open(r.photos, i)} accessibilityRole="imagebutton" accessibilityLabel={`후기 사진 ${i + 1} 크게 보기`}>
                <Image source={{ uri: u }} style={s.photo} />
              </Pressable>
            ) : (
              <Image key={i} source={{ uri: u }} style={s.photo} accessibilityLabel="후기 사진" />
            ),
          )}
          {full ? viewer.node : null}
        </View>
      ) : null}
      {r.report ? (
        <View style={s.report}>
          <Ionicons name="flag-outline" size={13} color={C.mut} />
          <Text style={s.reportT}>{r.report.status === 'hidden' ? '맡김이 가렸어요 · 손님에게 안 보여요' : r.report.status === 'kept' ? '신고 검토 끝 · 그대로 보여요' : '신고함 · 맡김이 확인하고 있어요'}</Text>
        </View>
      ) : null}
      {r.reply ? (
        <View style={s.reply}>
          <Text style={s.replyH}>사장님 답글 · {shortDate(r.reply.at)}</Text>
          <Text style={s.replyT} numberOfLines={full ? undefined : 2}>
            {r.reply.text}
          </Text>
        </View>
      ) : onPress ? (
        <View style={s.need}>
          <Ionicons name="chatbubble-outline" size={14} color={C.accText} />
          <Text style={s.needT}>답글 달기</Text>
        </View>
      ) : null}
    </>
  );
  if (!onPress) return <View style={s.wrap}>{body}</View>;
  return (
    <Pressable onPress={onPress} style={({ pressed }) => [s.wrap, pressed && { backgroundColor: C.soft }]} accessibilityRole="button" accessibilityLabel={`별 ${r.rating}개 후기${r.reply ? '' : ', 답글 없음'}`}>
      {body}
    </Pressable>
  );
}

const s = StyleSheet.create({
  wrap: { paddingVertical: 14, gap: 6 },
  top: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  svc: { flex: 1, fontSize: 13, fontWeight: '700', color: C.ink },
  date: { fontSize: 12, color: C.mut },
  who: { fontSize: 12, color: C.mut },
  text: { fontSize: 14, color: C.ink, lineHeight: 21 },
  photos: { flexDirection: 'row', gap: 6 },
  photo: { width: 72, height: 72, borderRadius: 10, backgroundColor: C.soft },
  report: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  reportT: { fontSize: 12, color: C.mut, fontWeight: '600' },
  reply: { backgroundColor: C.soft, borderRadius: 12, padding: 12, gap: 3, marginTop: 2 },
  replyH: { fontSize: 12, fontWeight: '700', color: C.mut },
  replyT: { fontSize: 13, color: C.ink, lineHeight: 19 },
  need: { flexDirection: 'row', alignItems: 'center', gap: 4, marginTop: 2 },
  needT: { fontSize: 13, fontWeight: '700', color: C.accText },
});
