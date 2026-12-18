import {
  Btn, Card, colors as C, dateLabel, H, md, Note, Pill, QUOTE_LABEL, quoteHeadline, quoteOpen, quoteView, Row, Screen, useMarket, won,
} from '@matgim/core';
import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Image, Pressable, StyleSheet, Text, View } from 'react-native';

import { callShop, confirmAsk, run } from '@/features/notify';
import { Empty } from '@/features/parts';
import { QUOTE_TONE } from '@/features/quote';
import { useViewer } from '@/features/viewer';

const CANCEL = ['다른 곳에서 하기로 했어요', '일정이 바뀌었어요', '생각보다 비싸요'];

/** 내 견적: 요청 내용 · 방문 일정 · 받은 견적서. 수락하면 맡긴 일이 된다. */
export default function QuotePage() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { quotes, shopOf, acceptQuote, cancelQuote, live, demo, refresh } = useMarket();
  const viewer = useViewer();
  const [closing, setClosing] = useState(false);
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);
  const q = quotes.find((x) => x.id === id);
  const m = shopOf(q?.shopId);
  if (!q) return <Screen onRefresh={refresh} onBack={() => router.back()} title="견적"><Empty icon="document-text-outline" title="견적을 찾지 못했어요" /></Screen>;

  const v = quoteView(q);
  const name = m?.shop.name ?? '가게';
  const accept = async () => {
    if (!(await confirmAsk('이 견적으로 맡길까요?', `${name} · ${won(q.total ?? 0)}\n가게가 일을 시작하고, 끝나면 이 금액으로 결제해요. 더 드는 일은 따로 동의를 받아요.`, '수락'))) return;
    setBusy(true);
    const ok = await run(async () => {
      const j = await acceptQuote(q.id);
      router.replace({ pathname: '/job/[id]', params: { id: j.id } });
    });
    if (!ok) setBusy(false);
  };

  let footer: React.ReactNode = null;
  if (closing)
    footer = (
      <>
        <Btn label={v === 'quoted' ? '견적 거절하기' : '요청 거두기'} disabled={!reason} busy={busy} onPress={() => run(async () => { await cancelQuote(q.id, reason); setClosing(false); })} />
        <Btn label="돌아가기" kind="ghost" onPress={() => setClosing(false)} />
      </>
    );
  else if (v === 'quoted')
    footer = (
      <>
        <Btn label={`${won(q.total ?? 0)} 견적 수락하기`} busy={busy} onPress={accept} />
        <Btn label="거절하기" kind="ghost" onPress={() => setClosing(true)} />
      </>
    );
  else if (v === 'accepted' && q.jobId) footer = <Btn label="맡긴 일 보기" onPress={() => router.push({ pathname: '/job/[id]', params: { id: q.jobId! } })} />;
  else if ((v === 'expired' || v === 'declined' || v === 'cancelled') && m) footer = <Btn label="다시 견적 받기" kind="line" onPress={() => router.replace({ pathname: '/quote/new', params: { id: m.shop.id } })} />;

  return (
    <Screen onRefresh={refresh} onBack={() => router.back()} title="견적" footer={footer}>
      <Card tone={v === 'quoted' ? 'acc' : 'plain'}>
        <View style={s.head}>
          <Pill text={QUOTE_LABEL[v]} tone={QUOTE_TONE[v]} />
          <Pressable onPress={() => m && router.push({ pathname: '/shop/[id]', params: { id: m.shop.id } })} accessibilityRole="link">
            <Text style={s.shop}>{name} ›</Text>
          </Pressable>
        </View>
        <Text style={s.title}>{q.title}</Text>
        <Text style={s.line}>{quoteHeadline(q, name)}</Text>
      </Card>

      {!live && quoteOpen(q) && v !== 'quoted' ? (
        <View style={s.demo}>
          <Text style={s.demoT}>시연 모드 · 가게 쪽에서 일어나는 일</Text>
          <View style={s.demoRow}>
            {v === 'requested' ? <Btn label="보러 올 날 잡기" kind="line" onPress={() => run(() => demo.quoteVisit(q.id))} style={{ flex: 1 }} /> : null}
            <Btn label="견적 보내기" kind="line" onPress={() => run(() => demo.quoteSend(q.id))} style={{ flex: 1 }} />
          </View>
        </View>
      ) : null}

      {q.visit && (v === 'visit' || v === 'requested') ? (
        <Card>
          <Text style={s.visitT}>{`${dateLabel(q.visit.date)} ${q.visit.time}에 보러 와요`}</Text>
          {q.visit.note ? <Text style={s.visitN}>{q.visit.note}</Text> : null}
          {m ? (
            <Pressable onPress={() => callShop(m.shop.phone, m.shop.phone)} accessibilityRole="button" style={s.call}>
              <Text style={s.callT}>안 되면 가게에 전화하기</Text>
            </Pressable>
          ) : null}
        </Card>
      ) : null}

      {q.items.length && (v === 'quoted' || v === 'accepted' || v === 'expired') ? (
        <>
          <H sub={q.quotedAt ? `${md(q.quotedAt.slice(0, 10))}에 받음` : undefined}>견적서</H>
          <Card>
            {q.items.map((l, i) => (
              <Row key={i} k={l.name} v={won(l.amount)} />
            ))}
            <View style={s.hr} />
            <Row k="합계" v={won(q.total ?? 0)} strong />
            {q.startDate ? <Row k="시작 예정" v={dateLabel(q.startDate)} tone="mut" /> : null}
            {q.days ? <Row k="걸리는 날" v={`${q.days}일`} tone="mut" /> : null}
            {q.validUntil ? <Row k="이 견적은" v={`${md(q.validUntil)}까지`} tone="mut" /> : null}
            {q.note ? <Text style={s.note}>{q.note}</Text> : null}
          </Card>
          {v === 'quoted' ? <Note>수락하면 맡긴 일로 넘어가요. 결제는 일이 끝난 뒤 합계로 해요. 일하다 더 드는 것이 생기면 가게가 따로 동의를 받아요.</Note> : null}
        </>
      ) : null}

      <H>내가 보낸 요청</H>
      <Card>
        {q.area ? <Row k="어디·얼마나" v={q.area} /> : null}
        {q.wantDate ? <Row k="원하는 시작" v={`${dateLabel(q.wantDate)}쯤`} /> : null}
        <Row k="보낸 날" v={md(q.createdAt.slice(0, 10))} tone="mut" />
        {q.detail ? <Text style={s.detail}>{q.detail}</Text> : null}
        {q.photos.length ? (
          <View style={s.phs}>
            {q.photos.map((u, i) => (
              <Pressable key={u + i} onPress={() => viewer.open(q.photos, i)} accessibilityRole="imagebutton" accessibilityLabel={`사진 ${i + 1} 크게 보기`}>
                <Image source={{ uri: u }} style={s.ph} />
              </Pressable>
            ))}
          </View>
        ) : null}
      </Card>

      {closing ? (
        <>
          <H>까닭 (가게에 전해요)</H>
          <View style={s.wrap}>
            {CANCEL.map((r) => (
              <Pressable key={r} onPress={() => setReason(r)} style={[s.chip, reason === r && s.chipOn]} accessibilityRole="radio" accessibilityState={{ checked: reason === r }}>
                <Text style={[s.chipT, reason === r && s.chipTOn]}>{r}</Text>
              </Pressable>
            ))}
          </View>
        </>
      ) : quoteOpen(q) && v !== 'quoted' ? (
        <Pressable onPress={() => setClosing(true)} accessibilityRole="button" style={s.cancel}>
          <Text style={s.cancelT}>요청 거두기</Text>
        </Pressable>
      ) : null}
      {v === 'declined' || v === 'cancelled' ? <Note>{v === 'declined' ? '다른 가게에도 견적을 받아 보세요.' : `요청을 거뒀어요${q.reason ? ` · ${q.reason}` : ''}`}</Note> : null}
      {viewer.node}
    </Screen>
  );
}

const s = StyleSheet.create({
  head: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  shop: { fontSize: 14, fontWeight: '700', color: C.mut },
  title: { fontSize: 20, fontWeight: '800', color: C.ink, marginTop: 8 },
  line: { fontSize: 15, color: C.ink, marginTop: 4, lineHeight: 22 },
  demo: { backgroundColor: C.soft, borderRadius: 12, padding: 12, gap: 8 },
  demoT: { fontSize: 13, fontWeight: '700', color: C.mut },
  demoRow: { flexDirection: 'row', gap: 8 },
  visitT: { fontSize: 16, fontWeight: '800', color: C.accText },
  visitN: { fontSize: 14, color: C.ink, marginTop: 4 },
  call: { marginTop: 8, alignSelf: 'flex-start' },
  callT: { fontSize: 13, fontWeight: '800', color: C.accText },
  hr: { height: StyleSheet.hairlineWidth, backgroundColor: C.line, marginVertical: 6 },
  note: { fontSize: 14, color: C.mut, marginTop: 8, lineHeight: 20 },
  detail: { fontSize: 15, color: C.ink, lineHeight: 22, marginTop: 6 },
  phs: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 10 },
  ph: { width: 76, height: 76, borderRadius: 10, backgroundColor: C.soft },
  wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  chip: { minHeight: 40, paddingHorizontal: 14, borderRadius: 12, borderWidth: 1.5, borderColor: C.line, justifyContent: 'center', backgroundColor: '#fff' },
  chipOn: { borderColor: C.accText, backgroundColor: C.accSoft },
  chipT: { fontSize: 14, color: C.ink, fontWeight: '600' },
  chipTOn: { color: C.accText },
  cancel: { alignSelf: 'center', paddingVertical: 10 },
  cancelT: { fontSize: 14, color: C.mut, fontWeight: '700', textDecorationLine: 'underline' },
});
