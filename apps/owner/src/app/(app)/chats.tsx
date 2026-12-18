import Ionicons from '@expo/vector-icons/Ionicons';
import { chatUnread, chatUnreadCount, clock, colors as C, dateLabel, Note, Screen, useChat, useWide, ymd } from '@matgim/core';
import { router } from 'expo-router';
import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

const when = (iso: string) => (ymd(new Date(iso)) === ymd(new Date()) ? clock(iso) : dateLabel(ymd(new Date(iso)), true));

/** 손님 문의함: 손님이 가게 화면에서 '문의'로 보낸 글. 답하면 손님에게 알림이 가요. */
export default function Chats() {
  const chat = useChat();
  const wide = useWide();
  const [only, setOnly] = useState(false);
  const unread = chat.threads.filter((t) => chatUnread(t, 'owner'));
  const list = only ? unread : chat.threads;

  return (
    <Screen onRefresh={chat.refresh} title="손님 문의" onBack={wide ? undefined : () => router.back()} wide>
      <View style={s.tabs}>
        {[
          { on: false, label: `전체 ${chat.threads.length}` },
          { on: true, label: `답할 것 ${unread.length}` },
        ].map((x) => (
          <Pressable key={x.label} onPress={() => setOnly(x.on)} style={[s.tab, only === x.on && s.tabOn]} accessibilityRole="tab" accessibilityState={{ selected: only === x.on }}>
            <Text style={[s.tabT, only === x.on && s.tabTOn]}>{x.label}</Text>
          </Pressable>
        ))}
      </View>

      {list.length ? (
        <View>
          {list.map((t) => {
            const fresh = chatUnread(t, 'owner');
            const n = chatUnreadCount(t, 'owner');
            return (
              <Pressable
                key={t.id}
                onPress={() => router.push({ pathname: '/chat/[id]', params: { id: t.id } })}
                style={({ pressed }) => [s.row, fresh && s.rowNew, pressed && { opacity: 0.8 }]}
                accessibilityRole="button"
                accessibilityLabel={`${t.who}${fresh ? ` 답할 문의, 안 읽은 글 ${n}개` : ''}: ${t.lastText}`}>
                <View style={s.av}>
                  <Ionicons name="person" size={20} color={C.accText} />
                </View>
                <View style={{ flex: 1, minWidth: 0, gap: 3 }}>
                  <View style={s.top}>
                    <Text style={s.name} numberOfLines={1}>
                      {t.who}
                    </Text>
                    <Text style={s.at}>{when(t.lastAt)}</Text>
                  </View>
                  <View style={s.top}>
                    <Text style={[s.last, fresh && s.lastNew]} numberOfLines={1}>
                      {t.lastFrom === 'owner' ? '나: ' : ''}
                      {t.blockedBy ? '대화가 막혀 있어요' : t.lastText}
                    </Text>
                    {fresh ? (
                      <View style={s.tag}>
                        <Text style={s.tagT}>답하기</Text>
                      </View>
                    ) : null}
                    {n ? (
                      <View style={s.badge}>
                        <Text style={s.badgeT}>{n > 99 ? '99+' : n}</Text>
                      </View>
                    ) : null}
                  </View>
                </View>
              </Pressable>
            );
          })}
        </View>
      ) : (
        <View style={s.empty}>
          <Ionicons name="chatbubbles-outline" size={34} color="#c4c6cc" />
          <Text style={s.emptyH}>{only ? '답할 문의가 없어요' : '아직 손님 문의가 없어요'}</Text>
          <Text style={s.emptyP}>손님이 가게 화면에서 “문의”를 누르면 여기로 와요.</Text>
        </View>
      )}

      <Note>
        새 문의가 오면 문자(카카오 알림톡)로 한 번 알려 드려요. 읽기 전에 더 오는 글은 따로 알리지 않아요. 손님 번호는 끝 네 자리만 보여요.
      </Note>
    </Screen>
  );
}

const s = StyleSheet.create({
  tabs: { flexDirection: 'row', gap: 8 },
  tab: { paddingHorizontal: 14, paddingVertical: 8, borderRadius: 99, borderWidth: 1, borderColor: C.line },
  tabOn: { backgroundColor: C.ink, borderColor: C.ink },
  tabT: { fontSize: 14, fontWeight: '700', color: C.ink },
  tabTOn: { color: '#fff' },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 12, paddingHorizontal: 10, borderRadius: 14 },
  rowNew: { backgroundColor: '#fff8f3' },
  badge: { minWidth: 20, height: 20, borderRadius: 10, paddingHorizontal: 6, backgroundColor: '#e03131', alignItems: 'center', justifyContent: 'center' },
  badgeT: { color: '#fff', fontSize: 12, fontWeight: '800' },
  av: { width: 44, height: 44, borderRadius: 22, backgroundColor: C.accSoft, alignItems: 'center', justifyContent: 'center' },
  top: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  name: { flex: 1, fontSize: 15, fontWeight: '800', color: C.ink },
  at: { fontSize: 12, color: C.mut },
  last: { flex: 1, fontSize: 14, color: C.mut },
  lastNew: { color: C.ink, fontWeight: '600' },
  tag: { backgroundColor: C.accText, borderRadius: 99, paddingHorizontal: 8, paddingVertical: 2 },
  tagT: { color: '#fff', fontSize: 11, fontWeight: '800' },
  empty: { alignItems: 'center', gap: 6, paddingVertical: 40 },
  emptyH: { fontSize: 16, fontWeight: '800', color: C.ink },
  emptyP: { fontSize: 13, color: C.mut, textAlign: 'center' },
});
