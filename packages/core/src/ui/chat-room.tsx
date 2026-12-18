import Ionicons from '@expo/vector-icons/Ionicons';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Alert, Modal, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';

import { dateLabel, ymd } from '../biz/booking';
import { CHAT_REPORT_REASONS, CHAT_RULES, chatProblem, chatSeen, useChat, useChatRoom, type ChatThread } from '../chat';
import { clock } from '../market/view';
import { Screen } from './kit';
import { DemoBadge } from './parts';
import { C } from './theme';
import { toast } from './toast';

function ask(title: string, msg: string, ok: string): Promise<boolean> {
  if (Platform.OS === 'web') return Promise.resolve(globalThis.confirm?.(`${title}\n${msg}`) ?? true);
  return new Promise((res) =>
    Alert.alert(title, msg, [
      { text: '아니요', style: 'cancel', onPress: () => res(false) },
      { text: ok, style: 'destructive', onPress: () => res(true) },
    ]),
  );
}

/**
 * 대화방 화면 (손님·사장님 같이 씀).
 * thread 가 없으면(손님이 처음 문의할 때) intro 를 보여 주고, 첫 글을 보내면 대화방이 생긴다.
 */
export function ChatRoom(props: {
  thread: ChatThread | undefined;
  title: string;
  sub?: string;
  onBack: () => void;
  /** 글 보내기. 손님 첫 글이면 대화방을 만든다 */
  send: (body: string) => Promise<unknown>;
  intro?: ReactNode;
  /** 머리 오른쪽에 더 넣을 것 (전화 등) */
  right?: ReactNode;
  placeholder?: string;
}) {
  const chat = useChat();
  const { thread } = props;
  const room = useChatRoom(thread?.id);
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const [menu, setMenu] = useState<'' | 'menu' | 'report'>('');
  const sv = useRef<{ scrollToEnd: (o?: { animated?: boolean }) => void } | null>(null);
  const me = chat.side;
  const other = me === 'customer' ? '가게' : '손님';

  useEffect(() => {
    const t = setTimeout(() => sv.current?.scrollToEnd({ animated: room.msgs.length > 0 }), 50);
    return () => clearTimeout(t);
  }, [room.msgs.length]);

  const why = text.trim() ? chatProblem(text) : '';
  const go = async () => {
    if (busy || !text.trim()) return;
    if (why) return toast(why, undefined, 'err');
    setBusy(true);
    try {
      await props.send(text);
      setText('');
      await room.pull();
    } catch (e) {
      toast((e as Error).message || '보내지 못했어요. 다시 해 주세요.', undefined, 'err');
    } finally {
      setBusy(false);
    }
  };

  const blockedByMe = thread?.blockedBy === me;
  const blockedByThem = !!thread?.blockedBy && !blockedByMe;
  const lastMine = [...room.msgs].reverse().find((m) => m.from === me);
  const lastAny = room.msgs[room.msgs.length - 1];

  const toggleBlock = async () => {
    setMenu('');
    if (!thread) return;
    if (!blockedByMe) {
      const ok = await ask(`이 ${other}와 대화를 막을까요?`, `막으면 서로 글을 보낼 수 없어요. 나중에 풀 수 있어요.`, '막기');
      if (!ok) return;
    }
    try {
      await chat.block(thread.id, !blockedByMe);
      toast(blockedByMe ? '대화 차단을 풀었어요' : '대화를 막았어요');
    } catch (e) {
      toast((e as Error).message, undefined, 'err');
    }
  };
  const report = async (reason: string) => {
    setMenu('');
    if (!thread) return;
    try {
      await chat.report(thread.id, reason);
      toast('신고했어요', '맡김이 대화를 보고 확인할게요.', 'done');
    } catch (e) {
      toast((e as Error).message, undefined, 'err');
    }
  };

  let lastDay = '';
  return (
    <Screen
      scroll={false}
      onBack={props.onBack}
      title={props.title}
      right={
        <View style={s.head}>
          {props.right}
          {thread ? (
            <Pressable onPress={() => setMenu('menu')} hitSlop={8} accessibilityRole="button" accessibilityLabel="대화 메뉴 (차단·신고)" style={s.more}>
              <Ionicons name="ellipsis-horizontal" size={22} color={C.ink} />
            </Pressable>
          ) : null}
        </View>
      }
      footer={
        blockedByThem ? (
          <Text style={s.blocked}>{me === 'customer' ? '이 가게와는 지금 대화할 수 없어요. 급한 일은 가게에 전화해 주세요.' : '손님이 대화를 막았어요.'}</Text>
        ) : blockedByMe ? (
          <Pressable onPress={toggleBlock} style={s.unblock} accessibilityRole="button">
            <Text style={s.unblockT}>내가 막은 대화예요 · 차단 풀기</Text>
          </Pressable>
        ) : (
          <View>
            {why ? <Text style={s.why}>{why}</Text> : null}
            <View style={s.bar}>
              <TextInput
                value={text}
                onChangeText={setText}
                placeholder={props.placeholder ?? '메시지 보내기'}
                placeholderTextColor="#9a9ca3"
                multiline
                maxLength={CHAT_RULES.body}
                style={s.input}
                accessibilityLabel="보낼 글"
              />
              <Pressable
                onPress={go}
                disabled={busy || !text.trim() || !!why}
                style={[s.send, (busy || !text.trim() || !!why) && s.sendOff]}
                accessibilityRole="button"
                accessibilityLabel="보내기">
                <Ionicons name="arrow-up" size={20} color="#fff" />
              </Pressable>
            </View>
          </View>
        )
      }>
      {props.sub ? <Text style={s.sub}>{props.sub}</Text> : null}
      <ScrollView ref={sv as never} style={{ flex: 1 }} contentContainerStyle={s.list} keyboardShouldPersistTaps="handled">
        {!room.msgs.length && room.loaded ? props.intro ?? null : null}
        {room.msgs.map((m) => {
          const day = ymd(new Date(m.at));
          const showDay = day !== lastDay;
          lastDay = day;
          const mine = m.from === me;
          return (
            <View key={m.id}>
              {showDay ? <Text style={s.day}>{dateLabel(day)}</Text> : null}
              <View style={[s.row, mine && s.rowMe]}>
                {mine ? (
                  <View style={s.metaMe}>
                    {thread && m === lastMine && chatSeen(thread, me, m.at) ? <Text style={s.seen}>읽음</Text> : null}
                    <Text style={s.at}>{clock(m.at)}</Text>
                  </View>
                ) : null}
                <View style={[s.bub, mine ? s.bubMe : s.bubThem]}>
                  <Text style={[s.body, mine && s.bodyMe]} selectable>
                    {m.body}
                  </Text>
                </View>
                {!mine ? <Text style={s.at}>{clock(m.at)}</Text> : null}
              </View>
            </View>
          );
        })}
        {!chat.live && thread && chat.backend.demoIncoming && lastAny?.from === me ? (
          <Pressable
            onPress={() => chat.backend.demoIncoming?.(thread.id).then(room.pull).then(chat.refresh)}
            style={s.demo}
            accessibilityRole="button">
            <DemoBadge text={`시연: ${other} 답장 받기`} />
          </Pressable>
        ) : null}
      </ScrollView>

      <Modal visible={!!menu} transparent animationType="fade" onRequestClose={() => setMenu('')}>
        <Pressable style={s.dim} onPress={() => setMenu('')} accessibilityLabel="닫기">
          <Pressable style={s.sheet} onPress={() => {}}>
            {menu === 'menu' ? (
              <>
                <Text style={s.sheetH}>대화 메뉴</Text>
                <Pressable onPress={toggleBlock} style={s.opt} accessibilityRole="button">
                  <Ionicons name={blockedByMe ? 'lock-open-outline' : 'ban-outline'} size={20} color={C.ink} />
                  <Text style={s.optT}>{blockedByMe ? '차단 풀기' : `이 ${other}와 대화 막기`}</Text>
                </Pressable>
                <Pressable onPress={() => setMenu('report')} style={s.opt} accessibilityRole="button">
                  <Ionicons name="flag-outline" size={20} color={C.danger} />
                  <Text style={[s.optT, { color: C.danger }]}>맡김에 신고하기</Text>
                </Pressable>
              </>
            ) : (
              <>
                <Text style={s.sheetH}>무엇이 문제인가요?</Text>
                <Text style={s.sheetP}>맡김 운영자가 이 대화를 보고 확인해요. {other}에게는 신고한 사실을 알리지 않아요.</Text>
                {CHAT_REPORT_REASONS.map((r) => (
                  <Pressable key={r} onPress={() => report(r)} style={s.opt} accessibilityRole="button">
                    <Text style={s.optT}>{r}</Text>
                  </Pressable>
                ))}
              </>
            )}
            <Pressable onPress={() => setMenu('')} style={[s.opt, { justifyContent: 'center' }]} accessibilityRole="button">
              <Text style={[s.optT, { color: C.mut }]}>닫기</Text>
            </Pressable>
          </Pressable>
        </Pressable>
      </Modal>
    </Screen>
  );
}

const s = StyleSheet.create({
  head: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  more: { padding: 4 },
  sub: { fontSize: 12, color: C.mut, textAlign: 'center', marginBottom: 4 },
  list: { paddingVertical: 8, gap: 6, flexGrow: 1 },
  day: { alignSelf: 'center', fontSize: 12, color: C.mut, backgroundColor: C.soft, borderRadius: 99, paddingHorizontal: 10, paddingVertical: 3, marginVertical: 8 },
  row: { flexDirection: 'row', alignItems: 'flex-end', gap: 6, maxWidth: '100%' },
  rowMe: { justifyContent: 'flex-end' },
  metaMe: { alignItems: 'flex-end' },
  bub: { maxWidth: '76%', borderRadius: 18, paddingHorizontal: 14, paddingVertical: 9 },
  bubMe: { backgroundColor: C.accText, borderBottomRightRadius: 6 },
  bubThem: { backgroundColor: C.soft, borderBottomLeftRadius: 6 },
  body: { fontSize: 15, lineHeight: 21, color: C.ink },
  bodyMe: { color: '#fff' },
  at: { fontSize: 11, color: '#9a9ca3' },
  seen: { fontSize: 11, color: C.accText, fontWeight: '700' },
  demo: { alignSelf: 'center', marginTop: 10 },
  why: { fontSize: 12, color: C.danger, marginBottom: 6 },
  bar: { flexDirection: 'row', alignItems: 'flex-end', gap: 8 },
  input: {
    flex: 1, minHeight: 46, maxHeight: 120, borderWidth: 1, borderColor: C.line, borderRadius: 23, paddingHorizontal: 16,
    paddingTop: 12, paddingBottom: 12, fontSize: 15, color: C.ink, backgroundColor: '#fff',
  },
  send: { width: 46, height: 46, borderRadius: 23, backgroundColor: C.accText, alignItems: 'center', justifyContent: 'center' },
  sendOff: { backgroundColor: '#d4d5d9' },
  blocked: { fontSize: 14, color: C.mut, textAlign: 'center', paddingVertical: 12 },
  unblock: { alignItems: 'center', paddingVertical: 12 },
  unblockT: { fontSize: 14, color: C.accText, fontWeight: '700' },
  dim: { flex: 1, backgroundColor: 'rgba(0,0,0,0.35)', justifyContent: 'flex-end', alignItems: 'center' },
  sheet: { width: '100%', maxWidth: 520, backgroundColor: '#fff', borderTopLeftRadius: 20, borderTopRightRadius: 20, padding: 20, paddingBottom: 28, gap: 2 },
  sheetH: { fontSize: 17, fontWeight: '800', color: C.ink, marginBottom: 6 },
  sheetP: { fontSize: 13, color: C.mut, lineHeight: 19, marginBottom: 6 },
  opt: { flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 50 },
  optT: { fontSize: 15, color: C.ink, fontWeight: '600' },
});
