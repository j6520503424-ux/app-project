import Ionicons from '@expo/vector-icons/Ionicons';
import { ChatRoom, colors as C, formatTel, useChat, useMarket, withDefaults } from '@matgim/core';
import { router, useLocalSearchParams } from 'expo-router';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { callShop } from '@/features/notify';
import { pickPhotos } from '@/features/photos';

/** 가게에 문의: 가게와 나의 1:1 대화. 처음 보내면 대화가 생긴다. */
export default function ShopChat() {
  const { shop: shopId } = useLocalSearchParams<{ shop: string }>();
  const { shopOf } = useMarket();
  const chat = useChat();
  const m = shopOf(shopId);
  const t = chat.threadForShop(shopId);
  const name = m?.shop.name ?? t?.shopName ?? '가게';

  return (
    <ChatRoom
      thread={t}
      title={name}
      sub="가게가 답하면 알림으로 알려 드려요"
      onBack={() => (router.canGoBack() ? router.back() : router.replace('/chats'))}
      other={{ name, logo: m ? withDefaults(m.shop.profile).logoUri : undefined }}
      send={(body, photo) => chat.ask(t?.shopId ?? shopId, name, body, photo)}
      pickPhoto={async () => (await pickPhotos('library', false))[0]}
      placeholder={`${name}에 물어보기`}
      right={
        m?.shop.phone ? (
          <Pressable onPress={() => callShop(m.shop.phone, formatTel(m.shop.phone))} hitSlop={8} accessibilityRole="button" accessibilityLabel="가게에 전화">
            <Ionicons name="call-outline" size={21} color={C.ink} />
          </Pressable>
        ) : null
      }
      intro={
        <View style={s.intro}>
          <View style={s.ico}>
            <Ionicons name="chatbubble-ellipses" size={26} color={C.accText} />
          </View>
          <Text style={s.h}>{name}에 궁금한 걸 물어보세요</Text>
          <Text style={s.p}>가격·걸리는 시간처럼 맡기기 전에 궁금한 것을 남기면, 가게가 앱으로 답해요. 답이 오면 알려 드려요.</Text>
          <View style={s.ex}>
            {['대략 얼마쯤 나와요?', '이번 주에 가능한가요?', '이런 것도 맡길 수 있나요?'].map((x) => (
              <Text key={x} style={s.exT}>
                “{x}”
              </Text>
            ))}
          </View>
          <Text style={s.small}>내 번호는 가게에 끝 네 자리만 보여요. 링크는 보낼 수 없어요.</Text>
        </View>
      }
    />
  );
}

const s = StyleSheet.create({
  intro: { alignItems: 'center', gap: 8, paddingVertical: 28, paddingHorizontal: 8 },
  ico: { width: 56, height: 56, borderRadius: 28, backgroundColor: C.accSoft, alignItems: 'center', justifyContent: 'center', marginBottom: 4 },
  h: { fontSize: 18, fontWeight: '800', color: C.ink, textAlign: 'center' },
  p: { fontSize: 14, color: C.mut, lineHeight: 21, textAlign: 'center' },
  ex: { gap: 6, alignSelf: 'stretch', backgroundColor: C.soft, borderRadius: 14, padding: 14, marginTop: 6 },
  exT: { fontSize: 14, color: C.ink },
  small: { fontSize: 12, color: C.mut, marginTop: 6, textAlign: 'center' },
});
