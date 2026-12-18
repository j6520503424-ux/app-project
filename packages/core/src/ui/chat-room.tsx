import Ionicons from '@expo/vector-icons/Ionicons';
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { Alert, Image, Modal, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View, type NativeScrollEvent, type NativeSyntheticEvent } from 'react-native';

import { dateLabel, ymd } from '../biz/booking';
import { CHAT_REPORT_REASONS, CHAT_RULES, chatProblem, chatSeen, useChat, useChatRoom, type ChatMsg, type ChatPending, type ChatThread } from '../chat';
import { clock } from '../market/view';
import { Screen } from './kit';
import { DemoBadge } from './parts';
import { C } from './theme';
import { buzz, toast } from './toast';

function ask(title: string, msg: string, ok: string): Promise<boolean> {
  if (Platform.OS === 'web') return Promise.resolve(globalThis.confirm?.(`${title}\n${msg}`) ?? true);
  return new Promise((res) =>
    Alert.alert(title, msg, [
      { text: '아니요', style: 'cancel', onPress: () => res(false) },
      { text: ok, style: 'destructive', onPress: () => res(true) },
    ]),
  );
}

/** 서버가 준 한국어 사유는 그대로, 그 밖(연결 끊김 등)은 쉬운 말로 */
const why = (e: unknown) => {
  const m = (e as Error)?.message ?? '';
  return /[가-힣]/.test(m) ? m : '인터넷 연결을 확인해 주세요.';
};

const minute = (iso: string) => iso.slice(0, 16);
const sameGroup = (a: { from: string; at: string } | undefined, b: { from: string; at: string } | undefined) =>
  !!a && !!b && a.from === b.from && minute(new Date(a.at).toISOString()) === minute(new Date(b.at).toISOString());

type Row = { kind: 'msg'; m: ChatMsg } | { kind: 'pending'; p: ChatPending };

/**
 * 대화방 화면 (손님·사장님 같이 씀). 메신저처럼:
 * - 내 글 옆 '1' = 상대가 아직 안 읽음 (읽으면 사라짐)
 * - 같은 사람이 1분 안에 이어 보낸 글은 묶어서 시각은 마지막에만, 상대 프로필은 처음에만
 * - 들어왔을 때 안 읽은 글 앞에 '여기까지 읽었어요' 줄
 * - 보내는 글은 바로 뜨고(보내는 중), 못 보내면 다시 보내기·지우기
 * - 사진 보내기·크게 보기, 위로 올려 보는 중 새 글이 오면 '새 글' 버튼
 * thread 가 없으면(손님이 처음 문의할 때) intro 를 보여 주고, 첫 글을 보내면 대화방이 생긴다.
 */
export function ChatRoom(props: {
  thread: ChatThread | undefined;
  title: string;
  sub?: string;
  onBack: () => void;
  /** 상대 프로필 (이름·로고) */
  other: { name: string; logo?: string; icon?: keyof typeof Ionicons.glyphMap };
  /** 글·사진 보내기. 손님 첫 글이면 대화방을 만든다 */
  send: (body: string, photo?: string) => Promise<unknown>;
  /** 사진 고르기 (없으면 사진 버튼을 안 보여 준다) */
  pickPhoto?: () => Promise<string | undefined>;
  intro?: ReactNode;
  right?: ReactNode;
  placeholder?: string;
}) {
  const chat = useChat();
  const room = useChatRoom(props.thread?.id, props.thread);
  const thread = room.thread;
  const [text, setText] = useState('');
  const [photo, setPhoto] = useState<string | undefined>();
  const [menu, setMenu] = useState<'' | 'menu' | 'report'>('');
  const [big, setBig] = useState<string | undefined>();
  const [fresh, setFresh] = useState(0);
  const sv = useRef<{ scrollToEnd: (o?: { animated?: boolean }) => void } | null>(null);
  const atBottom = useRef(true);
  const me = chat.side;
  const other = me === 'customer' ? '가게' : '손님';
  const otherI = me === 'customer' ? '가게가' : '손님이';
  const otherWa = me === 'customer' ? '가게와' : '손님과';

  // 들어올 때 내가 마지막으로 읽은 시각 → 그 뒤 상대 글 앞에 '여기까지 읽었어요'
  const openedRead = useRef<string | null>(null);
  if (openedRead.current === null && props.thread) openedRead.current = me === 'customer' ? props.thread.customerReadAt : props.thread.ownerReadAt;
  const firstUnread = useMemo(() => {
    const since = openedRead.current;
    if (!since) return undefined;
    const i = room.msgs.findIndex((m) => m.from !== me && m.at > since);
    return i > 0 ? room.msgs[i].n : undefined;
    // 처음 불러온 목록 기준으로 한 번만 정한다
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [room.loaded]);

  // 새 글: 맨 아래를 보고 있거나 내가 보낸 거면 내려가고, 위를 보고 있으면 '새 글' 버튼
  const count = room.msgs.length + room.pending.length;
  const prevCount = useRef(0);
  useEffect(() => {
    const added = count - prevCount.current;
    const lastMine = room.pending.length > 0 || room.msgs[room.msgs.length - 1]?.from === me;
    if (prevCount.current === 0 || atBottom.current || lastMine) {
      const t = setTimeout(() => sv.current?.scrollToEnd({ animated: prevCount.current > 0 }), 60);
      setFresh(0);
      prevCount.current = count;
      return () => clearTimeout(t);
    }
    if (added > 0) setFresh((f) => f + added);
    prevCount.current = count;
  }, [count, me, room.msgs, room.pending.length]);
  const onScroll = (e: NativeSyntheticEvent<NativeScrollEvent>) => {
    const { contentOffset, layoutMeasurement, contentSize } = e.nativeEvent;
    atBottom.current = contentOffset.y + layoutMeasurement.height >= contentSize.height - 80;
    if (atBottom.current && fresh) setFresh(0);
  };

  const problem = text.trim() ? chatProblem(text, !!photo) : '';
  const can = (!!text.trim() || !!photo) && !problem;
  const go = () => {
    if (!can) return;
    const body = text;
    const ph = photo;
    setText('');
    setPhoto(undefined);
    atBottom.current = true;
    room.send(body, ph, props.send).then(() => buzz('tap')).catch((e) => toast('보내지 못했어요', why(e), 'err'));
  };
  const retry = (p: ChatPending) =>
    room.send(p.body, p.photo, props.send, p.key).catch((e) => toast('보내지 못했어요', why(e), 'err'));
  const attach = async () => {
    if (!props.pickPhoto) return;
    try {
      const uri = await props.pickPhoto();
      if (uri) setPhoto(uri);
    } catch {
      toast('사진을 열지 못했어요.', undefined, 'err');
    }
  };

  const blockedByMe = thread?.blockedBy === me;
  const blockedByThem = !!thread?.blockedBy && !blockedByMe;

  const toggleBlock = async () => {
    setMenu('');
    if (!thread) return;
    if (!blockedByMe) {
      const ok = await ask(`이 ${otherWa} 대화를 막을까요?`, '막으면 서로 글을 보낼 수 없어요. 나중에 풀 수 있어요.', '막기');
      if (!ok) return;
    }
    try {
      await chat.block(thread.id, !blockedByMe);
      await room.pull();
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

  const rows: Row[] = [...room.msgs.map((m) => ({ kind: 'msg' as const, m })), ...room.pending.map((p) => ({ kind: 'pending' as const, p }))];
  const head = (r: Row | undefined) => (r ? (r.kind === 'msg' ? { from: r.m.from, at: r.m.at } : { from: me, at: r.p.at }) : undefined);
  const lastAny = room.msgs[room.msgs.length - 1];

  const avatar = (
    <View style={s.av}>
      {props.other.logo ? <Image source={{ uri: props.other.logo }} style={s.avImg} /> : props.other.icon ? <Ionicons name={props.other.icon} size={18} color={C.accText} /> : <Text style={s.avT}>{props.other.name.slice(0, 1)}</Text>}
    </View>
  );

  let lastDay = '';
  return (
    <Screen
      scroll={false}
      onBack={props.onBack}
      title={props.title}
      right={
        <View style={s.headR}>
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
            {problem ? <Text style={s.why}>{problem}</Text> : null}
            {photo ? (
              <View style={s.prev}>
                <Image source={{ uri: photo }} style={s.prevImg} accessibilityLabel="보낼 사진" />
                <Text style={s.prevT}>사진 1장{text.trim() ? ' + 글' : ''}을 같이 보내요</Text>
                <Pressable onPress={() => setPhoto(undefined)} hitSlop={8} accessibilityRole="button" accessibilityLabel="사진 빼기">
                  <Ionicons name="close-circle" size={22} color={C.mut} />
                </Pressable>
              </View>
            ) : null}
            <View style={s.bar}>
              {props.pickPhoto ? (
                <Pressable onPress={attach} style={s.plus} accessibilityRole="button" accessibilityLabel="사진 보내기">
                  <Ionicons name="image-outline" size={22} color={C.ink} />
                </Pressable>
              ) : null}
              <TextInput
                value={text}
                onChangeText={setText}
                placeholder={props.placeholder ?? '메시지 보내기'}
                placeholderTextColor="#9a9ca3"
                multiline
                maxLength={CHAT_RULES.body}
                style={s.input}
                accessibilityLabel="보낼 글"
                onKeyPress={(e) => {
                  // 웹(PC): Enter 로 보내기, Shift+Enter 는 줄바꿈
                  const ne = e.nativeEvent as unknown as { key: string; shiftKey?: boolean; isComposing?: boolean };
                  if (Platform.OS === 'web' && ne.key === 'Enter' && !ne.shiftKey && !ne.isComposing) {
                    (e as unknown as { preventDefault: () => void }).preventDefault();
                    go();
                  }
                }}
              />
              <Pressable onPress={go} disabled={!can} style={[s.send, !can && s.sendOff]} accessibilityRole="button" accessibilityLabel="보내기">
                <Ionicons name="arrow-up" size={20} color="#fff" />
              </Pressable>
            </View>
          </View>
        )
      }>
      {props.sub ? <Text style={s.sub}>{props.sub}</Text> : null}
      <View style={{ flex: 1 }}>
        <ScrollView ref={sv as never} style={{ flex: 1 }} contentContainerStyle={s.list} keyboardShouldPersistTaps="handled" onScroll={onScroll} scrollEventThrottle={64}>
          {!rows.length && room.loaded ? props.intro ?? null : null}
          {rows.map((r, i) => {
            const h = head(r)!;
            const day = ymd(new Date(h.at));
            const showDay = day !== lastDay;
            lastDay = day;
            const prev = showDay ? undefined : head(rows[i - 1]);
            const next = head(rows[i + 1]);
            const first = !sameGroup(prev, h);
            const last = !sameGroup(h, next) || (next && ymd(new Date(next.at)) !== day);
            const mine = h.from === me;
            const m = r.kind === 'msg' ? r.m : undefined;
            const p = r.kind === 'pending' ? r.p : undefined;
            const body = m?.body ?? p?.body ?? '';
            const pic = m?.photo ?? p?.photo;
            const unread = mine && m && thread && !chatSeen(thread, me, m.at);
            return (
              <View key={m ? m.id : p!.key} style={first ? s.gapBig : undefined}>
                {showDay ? <Text style={s.day}>{dateLabel(day)}</Text> : null}
                {m && m.n === firstUnread ? (
                  <View style={s.divider} accessibilityRole="text">
                    <View style={s.divLine} />
                    <Text style={s.divT}>여기까지 읽었어요</Text>
                    <View style={s.divLine} />
                  </View>
                ) : null}
                <View style={[s.row, mine && s.rowMe]}>
                  {!mine ? (first ? avatar : <View style={s.avGap} />) : null}
                  <View style={[s.col, mine && { alignItems: 'flex-end' }]}>
                    {!mine && first ? <Text style={s.name}>{props.other.name}</Text> : null}
                    <View style={[s.line, mine && s.lineMe]}>
                      {mine ? (
                        <View style={s.metaMe}>
                          {p ? (
                            p.failed ? (
                              <View style={s.failRow}>
                                <Pressable onPress={() => retry(p)} style={s.failBtn} accessibilityRole="button" accessibilityLabel="다시 보내기">
                                  <Ionicons name="refresh" size={14} color="#fff" />
                                </Pressable>
                                <Pressable onPress={() => room.drop(p.key)} style={[s.failBtn, { backgroundColor: '#adb5bd' }]} accessibilityRole="button" accessibilityLabel="보내지 않고 지우기">
                                  <Ionicons name="close" size={14} color="#fff" />
                                </Pressable>
                              </View>
                            ) : (
                              <Text style={s.at}>보내는 중</Text>
                            )
                          ) : (
                            <>
                              {unread ? <Text style={s.one} accessibilityLabel="상대가 아직 안 읽음">1</Text> : null}
                              {last ? <Text style={s.at}>{clock(h.at)}</Text> : null}
                            </>
                          )}
                        </View>
                      ) : null}
                      <View style={[s.bubWrap, p && !p.failed && { opacity: 0.55 }]}>
                        {pic ? (
                          <Pressable onPress={() => setBig(pic)} accessibilityRole="button" accessibilityLabel="사진 크게 보기">
                            <Image source={{ uri: pic }} style={[s.pic, body ? s.picTop : null]} resizeMode="cover" />
                          </Pressable>
                        ) : null}
                        {body ? (
                          <View style={[s.bub, mine ? s.bubMe : s.bubThem, first && (mine ? s.tailMe : s.tailThem), pic ? s.bubUnderPic : null, p?.failed && s.bubFail]}>
                            <Text style={[s.body, mine && s.bodyMe]} selectable>
                              {body}
                            </Text>
                          </View>
                        ) : null}
                      </View>
                      {!mine && last ? <Text style={s.at}>{clock(h.at)}</Text> : null}
                    </View>
                    {p?.failed ? <Text style={s.failT}>못 보냈어요 · 다시 보내거나 지울 수 있어요</Text> : null}
                  </View>
                </View>
              </View>
            );
          })}
          {!chat.live && thread && chat.backend.demoIncoming && lastAny?.from === me && !room.pending.length ? (
            <Pressable onPress={() => chat.backend.demoIncoming?.(thread.id).then(room.pull).then(chat.refresh)} style={s.demo} accessibilityRole="button">
              <DemoBadge text={`시연: ${otherI} 읽고 답장하기`} />
            </Pressable>
          ) : null}
        </ScrollView>
        {fresh > 0 ? (
          <Pressable
            onPress={() => {
              atBottom.current = true;
              setFresh(0);
              sv.current?.scrollToEnd({ animated: true });
            }}
            style={s.freshBtn}
            accessibilityRole="button"
            accessibilityLabel={`새 글 ${fresh}개 보기`}>
            <Ionicons name="arrow-down" size={14} color="#fff" />
            <Text style={s.freshT}>새 글 {fresh}</Text>
          </Pressable>
        ) : null}
      </View>

      <Modal visible={!!big} transparent animationType="fade" onRequestClose={() => setBig(undefined)}>
        <Pressable style={s.bigDim} onPress={() => setBig(undefined)} accessibilityRole="button" accessibilityLabel="사진 닫기">
          {big ? <Image source={{ uri: big }} style={s.bigImg} resizeMode="contain" /> : null}
          <View style={s.bigX}>
            <Ionicons name="close" size={26} color="#fff" />
          </View>
        </Pressable>
      </Modal>

      <Modal visible={!!menu} transparent animationType="fade" onRequestClose={() => setMenu('')}>
        <Pressable style={s.dim} onPress={() => setMenu('')} accessibilityLabel="닫기">
          <Pressable style={s.sheet} onPress={() => {}}>
            {menu === 'menu' ? (
              <>
                <Text style={s.sheetH}>대화 메뉴</Text>
                <Pressable onPress={toggleBlock} style={s.opt} accessibilityRole="button">
                  <Ionicons name={blockedByMe ? 'lock-open-outline' : 'ban-outline'} size={20} color={C.ink} />
                  <Text style={s.optT}>{blockedByMe ? '차단 풀기' : `이 ${otherWa} 대화 막기`}</Text>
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
  headR: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  more: { padding: 4 },
  sub: { fontSize: 12, color: C.mut, textAlign: 'center', marginBottom: 4 },
  list: { paddingVertical: 8, gap: 3, flexGrow: 1 },
  gapBig: { marginTop: 8 },
  day: { alignSelf: 'center', fontSize: 12, color: C.mut, backgroundColor: C.soft, borderRadius: 99, paddingHorizontal: 10, paddingVertical: 3, marginVertical: 8 },
  divider: { flexDirection: 'row', alignItems: 'center', gap: 8, marginVertical: 10 },
  divLine: { flex: 1, height: 1, backgroundColor: '#f1c9b3' },
  divT: { fontSize: 12, color: C.accText, fontWeight: '700' },
  row: { flexDirection: 'row', alignItems: 'flex-start', gap: 8 },
  rowMe: { justifyContent: 'flex-end' },
  av: { width: 36, height: 36, borderRadius: 14, backgroundColor: C.accSoft, alignItems: 'center', justifyContent: 'center', overflow: 'hidden' },
  avImg: { width: 36, height: 36 },
  avT: { fontSize: 15, fontWeight: '800', color: C.accText },
  avGap: { width: 36 },
  col: { flexShrink: 1, maxWidth: '82%', gap: 3 },
  name: { fontSize: 12, color: C.mut, fontWeight: '600', marginLeft: 2 },
  line: { flexDirection: 'row', alignItems: 'flex-end', gap: 5 },
  lineMe: { justifyContent: 'flex-end' },
  metaMe: { alignItems: 'flex-end', minWidth: 8 },
  bubWrap: { flexShrink: 1 },
  bub: { borderRadius: 16, paddingHorizontal: 13, paddingVertical: 8 },
  bubMe: { backgroundColor: C.accText },
  bubThem: { backgroundColor: C.soft },
  tailMe: { borderTopRightRadius: 4 },
  tailThem: { borderTopLeftRadius: 4 },
  bubUnderPic: { marginTop: 4 },
  bubFail: { backgroundColor: '#f3a5a5' },
  body: { fontSize: 15, lineHeight: 21, color: C.ink },
  bodyMe: { color: '#fff' },
  pic: { width: 200, height: 200, borderRadius: 14, backgroundColor: C.soft },
  picTop: {},
  at: { fontSize: 11, color: '#9a9ca3' },
  one: { fontSize: 11, color: C.accText, fontWeight: '800' },
  failRow: { flexDirection: 'row', gap: 4 },
  failBtn: { width: 22, height: 22, borderRadius: 11, backgroundColor: '#e03131', alignItems: 'center', justifyContent: 'center' },
  failT: { fontSize: 11, color: '#e03131' },
  demo: { alignSelf: 'center', marginTop: 12 },
  freshBtn: {
    position: 'absolute', bottom: 10, alignSelf: 'center', flexDirection: 'row', alignItems: 'center', gap: 4,
    backgroundColor: C.ink, borderRadius: 99, paddingHorizontal: 12, paddingVertical: 7,
  },
  freshT: { color: '#fff', fontSize: 13, fontWeight: '700' },
  why: { fontSize: 12, color: C.danger, marginBottom: 6 },
  prev: { flexDirection: 'row', alignItems: 'center', gap: 10, marginBottom: 8, backgroundColor: C.soft, borderRadius: 12, padding: 8 },
  prevImg: { width: 44, height: 44, borderRadius: 8 },
  prevT: { flex: 1, fontSize: 13, color: C.ink },
  bar: { flexDirection: 'row', alignItems: 'flex-end', gap: 8 },
  plus: { width: 46, height: 46, borderRadius: 23, borderWidth: 1, borderColor: C.line, alignItems: 'center', justifyContent: 'center' },
  input: {
    flex: 1, minHeight: 46, maxHeight: 120, borderWidth: 1, borderColor: C.line, borderRadius: 23, paddingHorizontal: 16,
    paddingTop: 12, paddingBottom: 12, fontSize: 15, color: C.ink, backgroundColor: '#fff',
  },
  send: { width: 46, height: 46, borderRadius: 23, backgroundColor: C.accText, alignItems: 'center', justifyContent: 'center' },
  sendOff: { backgroundColor: '#d4d5d9' },
  blocked: { fontSize: 14, color: C.mut, textAlign: 'center', paddingVertical: 12 },
  unblock: { alignItems: 'center', paddingVertical: 12 },
  unblockT: { fontSize: 14, color: C.accText, fontWeight: '700' },
  bigDim: { flex: 1, backgroundColor: 'rgba(0,0,0,0.92)', alignItems: 'center', justifyContent: 'center' },
  bigImg: { width: '100%', height: '86%' },
  bigX: { position: 'absolute', top: 48, right: 20 },
  dim: { flex: 1, backgroundColor: 'rgba(0,0,0,0.35)', justifyContent: 'flex-end', alignItems: 'center' },
  sheet: { width: '100%', maxWidth: 520, backgroundColor: '#fff', borderTopLeftRadius: 20, borderTopRightRadius: 20, padding: 20, paddingBottom: 28, gap: 2 },
  sheetH: { fontSize: 17, fontWeight: '800', color: C.ink, marginBottom: 6 },
  sheetP: { fontSize: 13, color: C.mut, lineHeight: 19, marginBottom: 6 },
  opt: { flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 50 },
  optT: { fontSize: 15, color: C.ink, fontWeight: '600' },
});
