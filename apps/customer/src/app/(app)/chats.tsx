import Ionicons from '@expo/vector-icons/Ionicons';
import { chatUnreadCount, clock, colors as C, dateLabel, Screen, useChat, useMarket, withDefaults, ymd } from '@matgim/core';
import { router } from 'expo-router';
import { Image, Pressable, StyleSheet, Text, View } from 'react-native';

import { Empty } from '@/features/parts';

const when = (iso: string) => (ymd(new Date(iso)) === ymd(new Date()) ? clock(iso) : dateLabel(ymd(new Date(iso)), true));

/** 가게에 문의한 것: 가게마다 대화 하나 */
export default function Chats() {
  const chat = useChat();
  const { shopOf } = useMarket();
  return (
    <Screen onRefresh={chat.refresh} onBack={() => router.back()} title="가게에 문의한 것">
      {chat.threads.length ? (
        <View>
          {chat.threads.map((t) => {
            const m = shopOf(t.shopId);
            const logo = m ? withDefaults(m.shop.profile).logoUri : undefined;
            const fresh = chatUnreadCount(t, 'customer');
            return (
              <Pressable
                key={t.id}
                onPress={() => router.push({ pathname: '/chat/[shop]', params: { shop: t.shopId } })}
                style={({ pressed }) => [s.row, pressed && { opacity: 0.8 }]}
                accessibilityRole="button"
                accessibilityLabel={`${t.shopName}${fresh ? ` 안 읽은 글 ${fresh}개` : ''}: ${t.lastText}`}>
                <View style={s.logo}>{logo ? <Image source={{ uri: logo }} style={s.logoImg} /> : <Text style={s.logoT}>{t.shopName.slice(0, 1)}</Text>}</View>
                <View style={{ flex: 1, minWidth: 0, gap: 3 }}>
                  <View style={s.top}>
                    <Text style={s.name} numberOfLines={1}>
                      {t.shopName}
                    </Text>
                    <Text style={s.at}>{when(t.lastAt)}</Text>
                  </View>
                  <View style={s.top}>
                    <Text style={[s.last, fresh > 0 && s.lastNew]} numberOfLines={1}>
                      {t.lastFrom === 'customer' ? '나: ' : ''}
                      {t.blockedBy ? '대화가 막혀 있어요' : t.lastText}
                    </Text>
                    {fresh ? (
                      <View style={s.badge}>
                        <Text style={s.badgeT}>{fresh > 99 ? '99+' : fresh}</Text>
                      </View>
                    ) : null}
                  </View>
                </View>
              </Pressable>
            );
          })}
        </View>
      ) : (
        <Empty icon="chatbubble-ellipses-outline" title="아직 문의한 가게가 없어요" sub="가게 화면 아래 '문의'를 누르면 가게에 바로 물어볼 수 있어요." />
      )}
      <View style={s.note}>
        <Ionicons name="shield-checkmark-outline" size={14} color={C.mut} />
        <Text style={s.noteT}>불편한 대화는 대화방 ⋯ 메뉴에서 막거나 맡김에 신고할 수 있어요.</Text>
      </View>
    </Screen>
  );
}

const s = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 12 },
  logo: { width: 46, height: 46, borderRadius: 23, backgroundColor: C.accSoft, alignItems: 'center', justifyContent: 'center', overflow: 'hidden' },
  logoImg: { width: 46, height: 46 },
  logoT: { fontSize: 18, fontWeight: '800', color: C.accText },
  top: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  name: { flex: 1, fontSize: 15, fontWeight: '800', color: C.ink },
  at: { fontSize: 12, color: C.mut },
  last: { flex: 1, fontSize: 14, color: C.mut },
  lastNew: { color: C.ink, fontWeight: '600' },
  badge: { minWidth: 20, height: 20, borderRadius: 10, paddingHorizontal: 6, backgroundColor: '#e03131', alignItems: 'center', justifyContent: 'center' },
  badgeT: { color: '#fff', fontSize: 12, fontWeight: '800' },
  note: { flexDirection: 'row', gap: 6, alignItems: 'center', justifyContent: 'center', marginTop: 16 },
  noteT: { fontSize: 12, color: C.mut },
});
