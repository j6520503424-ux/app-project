import Ionicons from '@expo/vector-icons/Ionicons';
import { colors as C, Note, Screen, useBiz } from '@matgim/core';
import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { markSeen, ownerInbox, useSeenAt, type OwnerNote } from '@/features/inbox';

const TONE: Record<OwnerNote['tone'], { bg: string; fg: string }> = {
  acc: { bg: C.accSoft, fg: C.accText },
  ok: { bg: '#e6f4ea', fg: '#1e7b3a' },
  warn: { bg: '#fff3d6', fg: '#8a5a00' },
  mut: { bg: C.soft, fg: C.mut },
};
const dayKey = (iso: string) => new Date(iso).toDateString();
const dayText = (iso: string) => {
  const d = new Date(iso);
  const t = new Date();
  const y = new Date(t.getFullYear(), t.getMonth(), t.getDate() - 1);
  if (d.toDateString() === t.toDateString()) return '오늘';
  if (d.toDateString() === y.toDateString()) return '어제';
  return d.toLocaleDateString('ko-KR', { month: 'long', day: 'numeric', weekday: 'short' });
};
const hm = (iso: string) => new Date(iso).toLocaleTimeString('ko-KR', { hour: 'numeric', minute: '2-digit' });

/** 알림: 가게에 생긴 일을 시간 순서로. 열면 모두 읽음. */
export default function Inbox() {
  const { shop, jobs, bookings, reviews, refresh } = useBiz();
  const seenAt = useSeenAt(shop?.id);
  // 들어올 때의 값으로 '새 알림' 표시를 유지한다.
  const [since] = useState(seenAt);
  useEffect(() => {
    if (shop) markSeen(shop.id);
  }, [shop]);
  if (!shop) return null;
  const notes = ownerInbox(jobs, bookings, reviews);
  const days: { key: string; label: string; items: OwnerNote[] }[] = [];
  for (const n of notes) {
    const k = dayKey(n.at);
    const last = days[days.length - 1];
    if (last && last.key === k) last.items.push(n);
    else days.push({ key: k, label: dayText(n.at), items: [n] });
  }

  return (
    <Screen onRefresh={refresh} title="알림" onBack={() => router.back()}>
      {notes.length ? (
        days.map((d) => (
          <View key={d.key} style={{ gap: 8 }}>
            <Text style={s.day}>{d.label}</Text>
            {d.items.map((n) => {
              const fresh = n.at > since;
              const t = TONE[n.tone];
              return (
                <Pressable
                  key={n.key}
                  onPress={() => router.push(n.href)}
                  style={({ pressed }) => [s.row, fresh && s.rowNew, pressed && { opacity: 0.8 }]}
                  accessibilityRole="button"
                  accessibilityLabel={`${fresh ? '새 알림 ' : ''}${n.title} ${n.body}`}>
                  <View style={[s.ic, { backgroundColor: t.bg }]}>
                    <Ionicons name={n.icon} size={18} color={t.fg} />
                  </View>
                  <View style={{ flex: 1, gap: 2 }}>
                    <Text style={s.title} numberOfLines={1}>
                      {n.title}
                    </Text>
                    <Text style={s.body} numberOfLines={2}>
                      {n.body}
                    </Text>
                  </View>
                  <View style={{ alignItems: 'flex-end', gap: 6 }}>
                    <Text style={s.time}>{hm(n.at)}</Text>
                    {fresh ? <View style={s.dot} /> : null}
                  </View>
                </Pressable>
              );
            })}
          </View>
        ))
      ) : (
        <View style={s.empty}>
          <Ionicons name="notifications-off-outline" size={36} color={C.mut} />
          <Text style={s.emptyT}>아직 알림이 없어요</Text>
          <Text style={s.emptyB}>예약이 들어오거나 손님이 결제·후기를 남기면 여기에 모여요.</Text>
        </View>
      )}
      <Note>실제 앱에서는 이 알림이 폰 알림(푸시)으로도 와요. 시연판은 화면에서만 보여요.</Note>
    </Screen>
  );
}

const s = StyleSheet.create({
  day: { fontSize: 13, fontWeight: '700', color: C.mut, marginTop: 6 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 14, borderRadius: 14, backgroundColor: '#fff', borderWidth: 1, borderColor: C.line },
  rowNew: { backgroundColor: '#fffaf6', borderColor: '#ffd9c2' },
  ic: { width: 38, height: 38, borderRadius: 19, alignItems: 'center', justifyContent: 'center' },
  title: { fontSize: 15, fontWeight: '800', color: C.ink },
  body: { fontSize: 13, color: C.mut, lineHeight: 18 },
  time: { fontSize: 12, color: C.mut },
  dot: { width: 8, height: 8, borderRadius: 4, backgroundColor: C.acc },
  empty: { alignItems: 'center', gap: 8, paddingVertical: 48 },
  emptyT: { fontSize: 17, fontWeight: '800', color: C.ink },
  emptyB: { fontSize: 14, color: C.mut, textAlign: 'center', lineHeight: 20 },
});
