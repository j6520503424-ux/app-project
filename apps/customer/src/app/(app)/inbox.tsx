import Ionicons from '@expo/vector-icons/Ionicons';
import { clock, colors as C, dateLabel, Screen, useMarket, ymd } from '@matgim/core';
import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { inboxOf } from '@/features/inbox';
import { Empty } from '@/features/parts';

const TONE = { acc: C.accText, ok: '#2b8a3e', mut: C.mut };

/** 알림함: 카카오 알림톡으로 간 소식을 앱 안에도 모아 둔다 */
export default function Inbox() {
  const { jobs, bookings, shopOf, seenAt, markSeen, refresh } = useMarket();
  // 들어올 때 읽음 처리. 새 알림 표시는 들어오기 전 기준으로 이 화면에서는 남긴다.
  const [since] = useState(seenAt);
  useEffect(() => {
    markSeen().catch(() => {});
  }, [markSeen]);
  const list = inboxOf(jobs, bookings, shopOf);
  const days = list.map((n) => dateLabel(ymd(new Date(n.at))));

  return (
    <Screen onRefresh={refresh} onBack={() => router.back()} title="알림">
      {list.length ? (
        <View>
          {list.map((n, i) => {
            const fresh = n.at > since;
            return (
              <View key={n.key}>
                {i === 0 || days[i] !== days[i - 1] ? <Text style={s.day}>{days[i]}</Text> : null}
                <Pressable onPress={() => router.push(n.href)} style={({ pressed }) => [s.row, fresh && s.rowNew, pressed && { opacity: 0.8 }]} accessibilityRole="button" accessibilityLabel={`${fresh ? '새 알림 ' : ''}${n.shop} ${n.title}`}>
                  <View style={[s.ico, { backgroundColor: n.tone === 'acc' ? C.accSoft : n.tone === 'ok' ? '#ebfbee' : C.soft }]}>
                    <Ionicons name={n.icon} size={18} color={TONE[n.tone]} />
                  </View>
                  <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
                    <Text style={s.shop}>
                      {n.shop} <Text style={s.at}>{clock(n.at)}</Text>
                    </Text>
                    <Text style={s.title} numberOfLines={2}>
                      {n.title}
                    </Text>
                    <Text style={s.body} numberOfLines={1}>
                      {n.body}
                    </Text>
                  </View>
                  {fresh ? <View style={s.dot} /> : null}
                </Pressable>
              </View>
            );
          })}
        </View>
      ) : (
        <Empty icon="notifications-outline" title="아직 알림이 없어요" sub="가게가 사진을 보내거나 예약에 답하면 여기에 모여요." />
      )}
      <Text style={s.note}>알림은 카카오 알림톡(안 되면 문자)으로도 가요.</Text>
    </Screen>
  );
}

const s = StyleSheet.create({
  day: { fontSize: 13, fontWeight: '700', color: C.mut, marginTop: 10, marginBottom: 4 },
  row: { flexDirection: 'row', alignItems: 'flex-start', gap: 12, paddingVertical: 12, paddingHorizontal: 10, borderRadius: 14 },
  rowNew: { backgroundColor: '#fff8f3' },
  ico: { width: 36, height: 36, borderRadius: 18, alignItems: 'center', justifyContent: 'center' },
  shop: { fontSize: 13, fontWeight: '700', color: C.ink },
  at: { fontSize: 12, color: C.mut, fontWeight: '400' },
  title: { fontSize: 15, color: C.ink, fontWeight: '600', lineHeight: 20 },
  body: { fontSize: 13, color: C.mut },
  dot: { width: 8, height: 8, borderRadius: 4, backgroundColor: C.acc, marginTop: 6 },
  note: { fontSize: 12, color: C.mut, textAlign: 'center', marginTop: 8 },
});
