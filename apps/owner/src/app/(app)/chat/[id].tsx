import Ionicons from '@expo/vector-icons/Ionicons';
import { ChatRoom, colors as C, useChat } from '@matgim/core';
import { router, useLocalSearchParams } from 'expo-router';
import { StyleSheet, Text, View } from 'react-native';

import { pickPhotos } from '@/features/photos';

/** 손님 문의 대화방: 손님에게 답하기 */
export default function OwnerChat() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const chat = useChat();
  const t = chat.threadOf(id);
  const back = () => (router.canGoBack() ? router.back() : router.replace('/chats'));
  if (!t) {
    return (
      <ChatRoom
        thread={undefined}
        title="손님 문의"
        onBack={back}
        other={{ name: '손님' }}
        send={() => Promise.reject(new Error('문의를 찾지 못했어요.'))}
        intro={chat.ready ? <View style={s.intro}><Ionicons name="chatbubbles-outline" size={28} color={C.mut} /><Text style={s.p}>문의를 찾지 못했어요.</Text></View> : null}
      />
    );
  }
  return (
    <ChatRoom
      thread={t}
      title={t.who}
      sub="손님 번호는 끝 네 자리만 보여요 · 링크는 보낼 수 없어요"
      onBack={back}
      other={{ name: t.who, icon: 'person' }}
      send={(body, photo) => chat.reply(t.id, body, photo)}
      pickPhoto={async () => (await pickPhotos('library', false))[0]}
      placeholder="손님에게 답하기"
      intro={
        <View style={s.intro}>
          <Ionicons name="chatbubbles-outline" size={28} color={C.mut} />
          <Text style={s.p}>아직 글이 없어요.</Text>
        </View>
      }
    />
  );
}

const s = StyleSheet.create({
  intro: { alignItems: 'center', gap: 8, paddingVertical: 40 },
  p: { fontSize: 14, color: C.mut },
});
