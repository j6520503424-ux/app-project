import { colors as C, maskKrPhone, md, Note, Pill, QUOTE_LABEL, quoteOn, quoteView, Screen, useAuth, useBiz, won, type Quote, type QuoteView } from '@matgim/core';
import Ionicons from '@expo/vector-icons/Ionicons';
import { router } from 'expo-router';
import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { notify, run } from '@/features/notify';
import { openQuote, QUOTE_TONE } from '@/features/quote';

type Tab = 'todo' | 'sent' | 'done';
const TABS: { id: Tab; label: string }[] = [
  { id: 'todo', label: '답할 요청' },
  { id: 'sent', label: '보낸 견적' },
  { id: 'done', label: '끝난 것' },
];
const tabOf = (v: QuoteView): Tab => (v === 'requested' || v === 'visit' ? 'todo' : v === 'quoted' ? 'sent' : 'done');

/** 손님 견적 요청함: 답할 요청 · 보낸 견적 · 끝난 것 */
export default function Quotes() {
  const { quotes, shop, demoQuoteRequest } = useBiz();
  const { auth } = useAuth();
  const [tab, setTab] = useState<Tab>('todo');
  const list = quotes.filter((q) => tabOf(quoteView(q)) === tab);
  const count = (t: Tab) => quotes.filter((q) => tabOf(quoteView(q)) === t).length;
  const on = quoteOn(shop);

  return (
    <Screen title="견적 요청" onBack={() => router.back()}>
      {auth.demo ? (
        <Pressable
          style={s.demoBar}
          accessibilityRole="button"
          accessibilityLabel="시연: 손님 견적 요청 들어오기"
          onPress={() =>
            run(async () => {
              const q = await demoQuoteRequest();
              setTab('todo');
              notify('새 견적 요청이 왔어요', `${q.title} · ${q.area}`);
            })
          }>
          <Text style={s.demoT}>시연 모드</Text>
          <Text style={s.demoA}>손님 견적 요청 들어오기 ›</Text>
        </Pressable>
      ) : null}
      {!on ? (
        <Pressable onPress={() => router.push('/booking-settings')} style={s.off} accessibilityRole="button">
          <Text style={s.offT}>지금은 앱으로 견적 요청을 받지 않아요. 예약 설정에서 켤 수 있어요 ›</Text>
        </Pressable>
      ) : null}

      <View style={s.tabs} accessibilityRole="tablist">
        {TABS.map((t) => {
          const sel = t.id === tab;
          const n = count(t.id);
          return (
            <Pressable key={t.id} onPress={() => setTab(t.id)} style={[s.tab, sel && s.tabOn]} accessibilityRole="tab" accessibilityState={{ selected: sel }}>
              <Text style={[s.tabT, sel && s.tabTOn]} numberOfLines={1}>
                {t.label}
                {n ? ` ${n}` : ''}
              </Text>
            </Pressable>
          );
        })}
      </View>

      {list.length ? (
        <View style={s.card}>
          {list.map((q, i) => (
            <QuoteRow key={q.id} q={q} first={i === 0} />
          ))}
        </View>
      ) : (
        <Text style={s.empty}>
          {tab === 'todo' ? '답할 견적 요청이 없어요.\n손님이 사진과 함께 요청하면 여기에 들어와요.' : tab === 'sent' ? '손님 답을 기다리는 견적이 없어요.' : '끝난 견적이 없어요.'}
        </Text>
      )}
      <Note>손님이 견적을 수락하면 맡은 일에 들어와요. 금액은 견적 합계로 정해지고, 더 드는 일은 추가 작업으로 손님 동의를 받아요.</Note>
    </Screen>
  );
}

function QuoteRow({ q, first }: { q: Quote; first: boolean }) {
  const v = quoteView(q);
  const sub =
    v === 'visit' && q.visit
      ? `${md(q.visit.date)} ${q.visit.time} 방문`
      : v === 'quoted'
        ? `${won(q.total ?? 0)} · ${md(q.validUntil ?? '')}까지`
        : v === 'accepted'
          ? `${won(q.total ?? 0)} · 맡은 일로 넘어감`
          : `요청 ${md(q.createdAt.slice(0, 10))}${q.wantDate ? ` · 희망 ${md(q.wantDate)}` : ''}`;
  return (
    <Pressable onPress={() => openQuote(q.id)} style={[s.row, !first && s.rowLine]} accessibilityRole="button" accessibilityLabel={`${q.title} ${QUOTE_LABEL[v]}`}>
      <View style={{ flex: 1, gap: 3 }}>
        <Text style={s.main} numberOfLines={1}>
          {q.title}
        </Text>
        <Text style={s.sub} numberOfLines={1}>
          {[q.area, maskKrPhone(q.customerPhone)].filter(Boolean).join(' · ')}
        </Text>
        <Text style={s.sub2} numberOfLines={1}>
          {sub}
        </Text>
      </View>
      {q.photos.length ? (
        <View style={s.ph}>
          <Ionicons name="image-outline" size={13} color={C.mut} />
          <Text style={s.phT}>{q.photos.length}</Text>
        </View>
      ) : null}
      <Pill text={QUOTE_LABEL[v]} tone={QUOTE_TONE[v]} />
    </Pressable>
  );
}

const s = StyleSheet.create({
  demoBar: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', backgroundColor: C.soft, borderRadius: 10, paddingHorizontal: 12, paddingVertical: 9 },
  demoT: { fontSize: 13, fontWeight: '700', color: C.mut },
  demoA: { fontSize: 13, fontWeight: '800', color: C.ink },
  off: { backgroundColor: '#fff6e0', borderRadius: 12, padding: 12 },
  offT: { fontSize: 13, color: '#8a5a00', fontWeight: '700', lineHeight: 19 },
  tabs: { flexDirection: 'row', backgroundColor: C.soft, borderRadius: 12, padding: 4, gap: 4 },
  tab: { flex: 1, paddingVertical: 9, borderRadius: 9, alignItems: 'center' },
  tabOn: { backgroundColor: '#fff' },
  tabT: { fontSize: 14, fontWeight: '700', color: C.mut },
  tabTOn: { color: C.ink },
  card: { borderWidth: 1, borderColor: C.line, borderRadius: 16, paddingHorizontal: 14, backgroundColor: '#fff' },
  row: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 13 },
  rowLine: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: C.line },
  main: { fontSize: 15, fontWeight: '800', color: C.ink },
  sub: { fontSize: 13, color: C.mut },
  sub2: { fontSize: 13, color: C.accText, fontWeight: '700' },
  ph: { flexDirection: 'row', alignItems: 'center', gap: 2 },
  phT: { fontSize: 12, color: C.mut, fontWeight: '700' },
  empty: { fontSize: 14, color: C.mut, textAlign: 'center', paddingVertical: 28, lineHeight: 21 },
});
