/**
 * 가게에 문의: 손님 ↔ 가게 1:1 대화. 손님은 가게마다 대화방 하나, 가게는 문의함.
 * 서버 규칙은 supabase/migrations/20270113000000_chat.sql (글 500자, 링크·금칙어 막기, 알림은 안 읽은 첫 글에만).
 * 실제 서버가 없으면 폰 안에 시연 대화를 둔다.
 */
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { AppState } from 'react-native';

import { hasBannedWords, hasLink } from '../biz/words';
import { newId } from '../id';
import { check, type Sb } from '../live/rows';
import { createFiles, kickNotify } from '../live/files';
import { storage } from '../storage';

export type ChatSide = 'customer' | 'owner';

export type ChatThread = {
  id: string;
  shopId: string;
  shopName: string;
  /** 가게에 보이는 손님 이름 ('손님 ·1234') */
  who: string;
  lastAt: string;
  lastText: string;
  lastFrom?: ChatSide;
  customerReadAt: string;
  ownerReadAt: string;
  blockedBy?: ChatSide;
  createdAt: string;
  /** 손님·가게 쪽 안 읽은 글 수 */
  customerUnread: number;
  ownerUnread: number;
};

/** photo: 화면에 쓸 사진 주소. 사진만 보낸 글은 body 가 '' */
export type ChatMsg = { id: string; n: number; from: ChatSide; body: string; at: string; photo?: string };

export const CHAT_RULES = { body: 500 };

export const CHAT_REPORT_REASONS = ['욕설·괴롭힘', '광고·스팸', '사기 의심', '개인정보 요구', '그 밖의 문제'];

/** 보낼 수 없는 까닭 ('' 이면 보낼 수 있다). 서버 public.chat_clean 과 같은 규칙 */
export function chatProblem(body: string, withPhoto = false): string {
  const b = body.trim();
  if (!b) return withPhoto ? '' : '보낼 글을 적어 주세요.';
  if (b.length > CHAT_RULES.body) return `한 번에 ${CHAT_RULES.body}자까지 보낼 수 있어요.`;
  if (hasLink(b)) return '문의에는 주소(링크)를 넣을 수 없어요.';
  if (hasBannedWords(b)) return '쓸 수 없는 말이 들어 있어요. 고쳐서 다시 보내 주세요.';
  return '';
}

/** 내가 아직 안 읽은 글이 있는지 */
export function chatUnread(t: ChatThread, side: ChatSide): boolean {
  if (!t.lastFrom || t.lastFrom === side) return false;
  return t.lastAt > (side === 'customer' ? t.customerReadAt : t.ownerReadAt);
}

/** 내가 안 읽은 글 수 (목록의 빨간 숫자) */
export function chatUnreadCount(t: ChatThread, side: ChatSide): number {
  const n = side === 'customer' ? t.customerUnread : t.ownerUnread;
  return n > 0 ? n : chatUnread(t, side) ? 1 : 0;
}

/** 상대가 그 시각의 내 글을 읽었는지 ('1' 이 사라진다) */
export function chatSeen(t: ChatThread, side: ChatSide, at: string): boolean {
  return (side === 'customer' ? t.ownerReadAt : t.customerReadAt) >= at;
}

const preview = (b: string) => {
  const x = b.replace(/\s+/g, ' ').trim();
  return x.length > 60 ? `${x.slice(0, 59)}…` : x;
};

export interface ChatBackend {
  live: boolean;
  refreshMs: number;
  roomMs: number;
  threads(): Promise<ChatThread[]>;
  /** afterN 보다 뒤 글만 (없으면 최근 200개) */
  messages(chatId: string, afterN?: number): Promise<ChatMsg[]>;
  /** 손님: 가게에 보내기 → 대화방 id */
  ask(shopId: string, shopName: string, body: string, photoUri?: string): Promise<string>;
  /** 가게: 답하기 */
  reply(chatId: string, body: string, photoUri?: string): Promise<void>;
  /** 대화방 하나의 지금 상태 (읽은 시각·차단) */
  room(chatId: string): Promise<ChatThread | undefined>;
  read(chatId: string): Promise<void>;
  block(chatId: string, on: boolean): Promise<void>;
  report(chatId: string, reason: string): Promise<void>;
  /** 시연: 상대 쪽에서 글이 옴 */
  demoIncoming?(chatId: string): Promise<void>;
}

// ── 실제 서버 ─────────────────────────────────────────────
type ChatRow = {
  id: string; shop_id: string; who: string; last_at: string; last_text: string; last_from: ChatSide | null;
  customer_read_at: string; owner_read_at: string; blocked_by: ChatSide | null; created_at: string;
  customer_unread: number; owner_unread: number;
  shops?: { name: string } | null;
};
type MsgRow = { id: number; sender: ChatSide; body: string; photo: string | null; created_at: string };
const CHAT_COLS = 'id, shop_id, who, last_at, last_text, last_from, customer_read_at, owner_read_at, blocked_by, created_at, customer_unread, owner_unread, shops(name)';
const MSG_COLS = 'id, sender, body, photo, created_at';

const toThread = (r: ChatRow): ChatThread => ({
  id: r.id, shopId: r.shop_id, shopName: r.shops?.name ?? '가게', who: r.who, lastAt: r.last_at, lastText: r.last_text,
  lastFrom: r.last_from ?? undefined, customerReadAt: r.customer_read_at, ownerReadAt: r.owner_read_at,
  blockedBy: r.blocked_by ?? undefined, createdAt: r.created_at,
  customerUnread: r.customer_unread ?? 0, ownerUnread: r.owner_unread ?? 0,
});

export function createSupabaseChat(sb: Sb, side: ChatSide): ChatBackend {
  const files = createFiles(sb);
  const uidOf = async () => {
    const { data } = await sb.auth.getSession();
    const id = data.session?.user.id;
    if (!id) throw new Error('다시 로그인해 주세요.');
    return id;
  };
  const upload = async (uri?: string) => (uri ? files.put('chat-photos', `${await uidOf()}/${newId()}`, uri) : null);
  const toMsgs = async (rows: MsgRow[]): Promise<ChatMsg[]> => {
    const urls = await files.urls('chat-photos', rows.map((r) => r.photo));
    return rows.map((r) => ({ id: String(r.id), n: r.id, from: r.sender, body: r.body, at: r.created_at, photo: r.photo ? urls[r.photo] : undefined }));
  };
  return {
    live: true,
    refreshMs: 20000,
    roomMs: 4000,
    async threads() {
      const { data: s } = await sb.auth.getSession();
      const uid = s.session?.user.id;
      if (!uid) return [];
      let q = sb.from('chats').select(CHAT_COLS);
      // 사장님이 다른 가게에 손님으로 문의한 대화는 사장님 앱 문의함에 넣지 않는다
      q = side === 'customer' ? q.eq('customer_id', uid) : q.or(`customer_id.is.null,customer_id.neq.${uid}`);
      const rows = check(await q.order('last_at', { ascending: false }).limit(500)) as unknown as ChatRow[];
      return rows.map(toThread);
    },
    async messages(chatId, afterN) {
      if (afterN) {
        const rows = check(await sb.from('chat_messages').select(MSG_COLS).eq('chat_id', chatId).gt('id', afterN).order('id').limit(200)) as MsgRow[];
        return toMsgs(rows);
      }
      const rows = check(await sb.from('chat_messages').select(MSG_COLS).eq('chat_id', chatId).order('id', { ascending: false }).limit(200)) as MsgRow[];
      return toMsgs(rows.reverse());
    },
    async room(chatId) {
      const r = check(await sb.from('chats').select(CHAT_COLS).eq('id', chatId).maybeSingle()) as unknown as ChatRow | null;
      return r ? toThread(r) : undefined;
    },
    async ask(shopId, _name, body, photoUri) {
      const photo = await upload(photoUri);
      const id = check(await sb.rpc('chat_send', { p_shop: shopId, p_body: body.trim(), p_photo: photo })) as string;
      kickNotify(sb);
      return id;
    },
    async reply(chatId, body, photoUri) {
      const photo = await upload(photoUri);
      check(await sb.rpc('chat_reply', { p_chat: chatId, p_body: body.trim(), p_photo: photo }));
      kickNotify(sb);
    },
    async read(chatId) {
      check(await sb.rpc('chat_read', { p_chat: chatId }));
    },
    async block(chatId, on) {
      check(await sb.rpc('chat_block', { p_chat: chatId, p_on: on }));
    },
    async report(chatId, reason) {
      check(await sb.rpc('chat_report', { p_chat: chatId, p_reason: reason }));
    },
  };
}

// ── 시연 (폰 안) ──────────────────────────────────────────
type LocalData = { threads: ChatThread[]; msgs: Record<string, ChatMsg[]> };
const EPOCH = '1970-01-01T00:00:00.000Z';

const DEMO_ASKS: { who: string; mins: number; lines: [ChatSide, string][] }[] = [
  { who: '손님 ·4821', mins: 12, lines: [['customer', '안녕하세요. 오늘 저녁 7시쯤 맡기면 내일 오전에 찾을 수 있을까요?']] },
  {
    who: '손님 ·1057', mins: 95, lines: [
      ['customer', '주차는 가게 앞에 하면 되나요?'],
      ['owner', '네, 가게 앞 두 칸 쓰시면 돼요.'],
      ['customer', '감사합니다! 내일 갈게요.'],
    ],
  },
  { who: '손님 ·7730', mins: 60 * 26, lines: [['customer', '카드 결제 되나요?'], ['owner', '네, 앱에서 카드로 결제하시면 돼요.']] },
];

function demoOwnerSeed(shopId: string, shopName: string): LocalData {
  const threads: ChatThread[] = [];
  const msgs: Record<string, ChatMsg[]> = {};
  let n = 1;
  for (const d of DEMO_ASKS) {
    const id = newId();
    const base = Date.now() - d.mins * 60000;
    const list = d.lines.map(([from, body], i) => ({ id: String(n), n: n++, from, body, at: new Date(base + i * 60000).toISOString() }));
    const last = list[list.length - 1];
    msgs[id] = list;
    let tail = 0;
    for (let i = list.length - 1; i >= 0 && list[i].from === 'customer'; i--) tail++;
    threads.push({
      id, shopId, shopName, who: d.who, lastAt: last.at, lastText: preview(last.body), lastFrom: last.from,
      customerReadAt: last.at, ownerReadAt: last.from === 'owner' ? last.at : EPOCH, createdAt: list[0].at,
      customerUnread: 0, ownerUnread: tail,
    });
  }
  return { threads, msgs };
}

/** 시연 대화. 사장님 앱은 shop 을 주면 예시 손님 문의 세 개로 시작한다. */
export function createLocalChat(opts: { side: ChatSide; key: string; shop?: { id: string; name: string } }): ChatBackend {
  const KEY = `matgim-chat:${opts.side}:${opts.key}`;
  let mem: LocalData | null = null;
  const load = async (): Promise<LocalData> => {
    if (mem) return mem;
    const raw = await storage.getItem(KEY);
    mem = raw ? (JSON.parse(raw) as LocalData) : opts.side === 'owner' && opts.shop ? demoOwnerSeed(opts.shop.id, opts.shop.name) : { threads: [], msgs: {} };
    return mem;
  };
  const save = async () => {
    if (mem) await storage.setItem(KEY, JSON.stringify(mem));
  };
  const nextN = (d: LocalData) => Object.values(d.msgs).reduce((m, l) => Math.max(m, ...l.map((x) => x.n)), 0) + 1;
  const push = async (chatId: string, from: ChatSide, body: string, photo?: string) => {
    const d = await load();
    const t = d.threads.find((x) => x.id === chatId);
    if (!t) throw new Error('문의를 찾지 못했어요.');
    const at = new Date().toISOString();
    const n = nextN(d);
    const m: ChatMsg = { id: String(n), n, from, body: body.trim(), at, photo };
    d.msgs[chatId] = [...(d.msgs[chatId] ?? []), m];
    Object.assign(
      t,
      { lastAt: at, lastText: m.body ? preview(m.body) : '사진을 보냈어요', lastFrom: from },
      from === 'customer' ? { customerReadAt: at, customerUnread: 0, ownerUnread: (t.ownerUnread ?? 0) + 1 } : { ownerReadAt: at, ownerUnread: 0, customerUnread: (t.customerUnread ?? 0) + 1 },
    );
    d.threads = [t, ...d.threads.filter((x) => x.id !== chatId)];
    await save();
  };
  const guard = (body: string, photo?: string) => {
    const p = chatProblem(body, !!photo);
    if (p) throw new Error(p);
  };

  return {
    live: false,
    refreshMs: 0,
    roomMs: 0,
    async threads() {
      return [...(await load()).threads].sort((a, b) => (a.lastAt < b.lastAt ? 1 : -1)).map((t) => ({ ...t }));
    },
    async messages(chatId, afterN) {
      const l = (await load()).msgs[chatId] ?? [];
      return afterN ? l.filter((m) => m.n > afterN) : l.slice(-200);
    },
    async room(chatId) {
      const t = (await load()).threads.find((x) => x.id === chatId);
      return t ? { ...t } : undefined;
    },
    async ask(shopId, shopName, body, photo) {
      guard(body, photo);
      const d = await load();
      let t = d.threads.find((x) => x.shopId === shopId);
      if (t?.blockedBy === 'owner') throw new Error('이 가게와는 대화할 수 없어요.');
      if (t?.blockedBy === 'customer') throw new Error('내가 막은 대화예요. 차단을 풀고 보내 주세요.');
      if (!t) {
        const at = new Date().toISOString();
        t = { id: newId(), shopId, shopName, who: '나', lastAt: at, lastText: '', customerReadAt: at, ownerReadAt: EPOCH, createdAt: at, customerUnread: 0, ownerUnread: 0 };
        d.threads.unshift(t);
      }
      await push(t.id, 'customer', body, photo);
      return t.id;
    },
    async reply(chatId, body, photo) {
      guard(body, photo);
      const t = (await load()).threads.find((x) => x.id === chatId);
      if (t?.blockedBy === 'customer') throw new Error('손님이 대화를 막았어요.');
      if (t?.blockedBy === 'owner') throw new Error('내가 막은 대화예요. 차단을 풀고 보내 주세요.');
      await push(chatId, 'owner', body, photo);
    },
    async read(chatId) {
      const t = (await load()).threads.find((x) => x.id === chatId);
      if (!t) return;
      const at = new Date().toISOString();
      if (opts.side === 'customer') Object.assign(t, { customerReadAt: at, customerUnread: 0 });
      else Object.assign(t, { ownerReadAt: at, ownerUnread: 0 });
      await save();
    },
    async block(chatId, on) {
      const t = (await load()).threads.find((x) => x.id === chatId);
      if (!t) return;
      if (on && !t.blockedBy) t.blockedBy = opts.side;
      if (!on && t.blockedBy === opts.side) t.blockedBy = undefined;
      await save();
    },
    async report() {
      /* 시연: 운영자에게 가지 않는다 */
    },
    async demoIncoming(chatId) {
      const t = (await load()).threads.find((x) => x.id === chatId);
      if (!t) return;
      if (opts.side === 'customer') await push(chatId, 'owner', `안녕하세요, ${t.shopName}입니다. 확인하고 자세히 알려 드릴게요.`);
      else await push(chatId, 'customer', '네, 알겠습니다. 감사해요!');
    },
  };
}

// ── 화면에서 쓰는 것 ───────────────────────────────────────
type Chat = {
  ready: boolean;
  side: ChatSide;
  live: boolean;
  threads: ChatThread[];
  /** 안 읽은 대화 수 */
  unread: number;
  threadOf: (id: string | undefined) => ChatThread | undefined;
  threadForShop: (shopId: string | undefined) => ChatThread | undefined;
  refresh: () => Promise<void>;
  ask: (shopId: string, shopName: string, body: string, photoUri?: string) => Promise<string>;
  reply: (chatId: string, body: string, photoUri?: string) => Promise<void>;
  read: (chatId: string) => Promise<void>;
  block: (chatId: string, on: boolean) => Promise<void>;
  report: (chatId: string, reason: string) => Promise<void>;
  backend: ChatBackend;
};

const Ctx = createContext<Chat | null>(null);

export function ChatProvider(props: { side: ChatSide; backend: ChatBackend; children: ReactNode }) {
  const { side, backend } = props;
  const [threads, setThreads] = useState<ChatThread[]>([]);
  const [ready, setReady] = useState(false);

  const refresh = useCallback(async () => {
    try {
      setThreads(await backend.threads());
    } finally {
      setReady(true);
    }
  }, [backend]);

  useEffect(() => {
    setReady(false);
    refresh().catch(() => {});
    if (!backend.refreshMs) return;
    const t = setInterval(() => {
      if (AppState.currentState === 'active') refresh().catch(() => {});
    }, backend.refreshMs);
    const sub = AppState.addEventListener('change', (st) => {
      if (st === 'active') refresh().catch(() => {});
    });
    return () => {
      clearInterval(t);
      sub.remove();
    };
  }, [backend, refresh]);

  const value = useMemo<Chat>(() => {
    const after = <T,>(p: Promise<T>) => p.then(async (v) => {
      await refresh().catch(() => {});
      return v;
    });
    return {
      ready, side, live: backend.live, threads, backend,
      unread: threads.filter((t) => chatUnread(t, side)).length,
      threadOf: (id) => threads.find((t) => t.id === id),
      threadForShop: (shopId) => threads.find((t) => t.shopId === shopId),
      refresh,
      ask: (shopId, shopName, body, photoUri) => {
        const p = chatProblem(body, !!photoUri);
        if (p) return Promise.reject(new Error(p));
        return after(backend.ask(shopId, shopName, body, photoUri));
      },
      reply: (chatId, body, photoUri) => {
        const p = chatProblem(body, !!photoUri);
        if (p) return Promise.reject(new Error(p));
        return after(backend.reply(chatId, body, photoUri));
      },
      read: (chatId) => after(backend.read(chatId)),
      block: (chatId, on) => after(backend.block(chatId, on)),
      report: (chatId, reason) => backend.report(chatId, reason),
    };
  }, [ready, side, backend, threads, refresh]);

  return <Ctx.Provider value={value}>{props.children}</Ctx.Provider>;
}

export function useChat(): Chat {
  const c = useContext(Ctx);
  if (!c) throw new Error('useChat은 ChatProvider 안에서 써야 해요.');
  return c;
}

/** 보내는 중이거나 못 보낸 내 글 (화면에만) */
export type ChatPending = { key: string; body: string; photo?: string; at: string; failed?: boolean };

/**
 * 대화방 하나: 글 목록 + 지금 대화 상태(읽은 시각).
 * 열려 있는 동안 몇 초마다 새 글과 상대가 읽은 시각을 가져오고, 새 글이 오면 읽음으로 한다.
 * send: 보내는 글을 바로 화면에 띄우고(보내는 중), 실패하면 '다시 보내기'로 남긴다.
 */
export function useChatRoom(chatId: string | undefined, fallback?: ChatThread) {
  const chat = useChat();
  const { backend } = chat;
  const [msgs, setMsgs] = useState<ChatMsg[]>([]);
  const [loaded, setLoaded] = useState(false);
  const [live, setLive] = useState<ChatThread | undefined>(fallback);
  const [pending, setPending] = useState<ChatPending[]>([]);
  const lastN = useRef(0);
  const readRef = useRef(chat.read);
  readRef.current = chat.read;

  const pull = useCallback(async (full?: boolean) => {
    if (!chatId) return;
    const [got, room] = await Promise.all([backend.messages(chatId, full ? undefined : lastN.current || undefined), backend.room(chatId).catch(() => undefined)]);
    if (room) setLive(room);
    if (full) {
      setMsgs(got);
      lastN.current = got.length ? got[got.length - 1].n : 0;
    } else if (got.length) {
      setMsgs((m) => [...m, ...got.filter((g) => !m.some((x) => x.n === g.n))]);
      lastN.current = got[got.length - 1].n;
    }
    if (full || got.length) await readRef.current(chatId).catch(() => {});
  }, [backend, chatId]);

  useEffect(() => {
    lastN.current = 0;
    setMsgs([]);
    setLoaded(!chatId);
    if (!chatId) return;
    pull(true).catch(() => {}).finally(() => setLoaded(true));
    if (!backend.roomMs) return;
    const t = setInterval(() => {
      if (AppState.currentState === 'active') pull().catch(() => {});
    }, backend.roomMs);
    return () => clearInterval(t);
  }, [chatId, backend, pull]);

  /** 보내기: 화면에 먼저 띄우고 → 보내고 → 새로 가져온다 */
  const send = useCallback(async (body: string, photo: string | undefined, go: (body: string, photo?: string) => Promise<unknown>, key?: string) => {
    const k = key ?? `p${Date.now()}${Math.random().toString(36).slice(2, 6)}`;
    const item: ChatPending = { key: k, body: body.trim(), photo, at: new Date().toISOString() };
    setPending((l) => [...l.filter((x) => x.key !== k), item]);
    try {
      await go(body, photo);
      await pull().catch(() => {});
      setPending((l) => l.filter((x) => x.key !== k));
      return true;
    } catch (e) {
      setPending((l) => l.map((x) => (x.key === k ? { ...x, failed: true } : x)));
      throw e;
    }
  }, [pull]);
  const drop = useCallback((key: string) => setPending((l) => l.filter((x) => x.key !== key)), []);

  return { msgs, loaded, thread: live ?? fallback, pending, send, drop, pull: () => pull(true) };
}
