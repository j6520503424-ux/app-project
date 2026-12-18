import {
  addDaysYmd, Btn, Card, checkDraft, colors as C, dateLabel, Field, H, maskKrPhone, md, Note, Pill, QUOTE_LABEL, QUOTE_RULES, quoteView, Row, Screen,
  useAuth, useBiz, won, ymd, type QuoteLine,
} from '@matgim/core';
import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Linking, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import { run, toast } from '@/features/notify';
import { PhotoGrid } from '@/features/photo-grid';
import { QUOTE_TONE } from '@/features/quote';

type Mode = 'none' | 'visit' | 'quote' | 'decline';
const DECLINE = ['그 날은 일정이 꽉 찼어요', '저희가 하는 일이 아니에요', '거리가 멀어 가기 어려워요'];
const TIMES = ['09:00', '10:00', '11:00', '13:00', '14:00', '15:00', '16:00', '17:00', '18:00'];
const digits = (v: string) => Number(v.replace(/\D/g, '').slice(0, 9)) || 0;

export default function QuoteDetail() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { quotes, profile, visitQuote, sendQuote, declineQuote, demoQuoteAnswer, refresh } = useBiz();
  const { auth } = useAuth();
  const q = quotes.find((x) => x.id === id);
  const today = ymd(new Date());
  const [mode, setMode] = useState<Mode>('none');
  const [busy, setBusy] = useState(false);
  // 방문
  const [vDay, setVDay] = useState(q?.visit?.date ?? addDaysYmd(today, 1));
  const [vTime, setVTime] = useState(q?.visit?.time ?? '');
  const [vNote, setVNote] = useState(q?.visit?.note ?? '');
  // 견적서
  const [lines, setLines] = useState<{ name: string; amount: string }[]>(
    q?.items.length ? q.items.map((l) => ({ name: l.name, amount: String(l.amount) })) : [{ name: '', amount: '' }],
  );
  const [start, setStart] = useState(q?.startDate ?? '');
  const [days, setDays] = useState(q?.days ? String(q.days) : '');
  const [valid, setValid] = useState<number>(7);
  const [note, setNote] = useState(q?.note ?? '');
  // 거절
  const [reason, setReason] = useState('');
  const [own, setOwn] = useState('');

  if (!q) return <Screen title="견적" onBack={() => router.back()}><Note>찾을 수 없는 견적 요청이에요.</Note></Screen>;

  const v = quoteView(q);
  const open = v === 'requested' || v === 'visit';
  const act = async (fn: () => Promise<unknown>, done?: () => void) => {
    setBusy(true);
    const ok = await run(fn);
    setBusy(false);
    if (ok) {
      setMode('none');
      done?.();
    }
  };
  const items: QuoteLine[] = lines.map((l) => ({ name: l.name, amount: digits(l.amount) }));
  const draft = { items, startDate: start, days: digits(days), validDays: valid, note };
  const check = checkDraft(draft);
  const total = items.reduce((s, l) => s + l.amount, 0);
  const setLine = (i: number, p: Partial<{ name: string; amount: string }>) => setLines(lines.map((l, k) => (k === i ? { ...l, ...p } : l)));
  const addFromMenu = (name: string, price: number) => {
    const empty = lines.findIndex((l) => !l.name && !l.amount);
    const row = { name: name.slice(0, QUOTE_RULES.lineName), amount: price ? String(price) : '' };
    if (empty >= 0) setLines(lines.map((l, k) => (k === empty ? row : l)));
    else if (lines.length < QUOTE_RULES.lines) setLines([...lines, row]);
  };
  const call = () => Linking.openURL(`tel:${q.customerPhone.replace(/\D/g, '')}`);
  const why = own.trim() || reason;

  let footer: React.ReactNode = null;
  if (mode === 'visit')
    footer = (
      <>
        <Btn
          label={vTime ? `${dateLabel(vDay, true)} ${vTime} 방문 알리기` : '시간을 골라 주세요'}
          disabled={!vTime}
          busy={busy}
          onPress={() => act(() => visitQuote(q.id, { date: vDay, time: vTime, note: vNote }), () => toast('손님에게 방문 날짜를 알렸어요'))}
        />
        <Btn label="돌아가기" kind="ghost" onPress={() => setMode('none')} />
      </>
    );
  else if (mode === 'quote')
    footer = (
      <>
        <Btn
          label={check.error ? '견적서를 채워 주세요' : `${won(check.total)} 견적 보내기`}
          disabled={!!check.error}
          busy={busy}
          onPress={() => act(() => sendQuote(q.id, draft), () => toast('견적을 보냈어요', '손님이 수락하면 맡은 일에 들어와요.'))}
        />
        <Btn label="돌아가기" kind="ghost" onPress={() => setMode('none')} />
      </>
    );
  else if (mode === 'decline')
    footer = (
      <>
        <Btn
          label={v === 'quoted' ? '견적 거두고 손님에게 알리기' : '거절하고 손님에게 알리기'}
          disabled={!why}
          busy={busy}
          onPress={() => act(() => declineQuote(q.id, why))}
        />
        <Btn label="돌아가기" kind="ghost" onPress={() => setMode('none')} />
      </>
    );
  else if (open)
    footer = (
      <>
        <Btn label="견적서 쓰기" onPress={() => setMode('quote')} />
        <View style={s.row}>
          <Btn label={v === 'visit' ? '방문 날짜 바꾸기' : '보러 갈 날 잡기'} kind="line" onPress={() => setMode('visit')} style={{ flex: 1 }} />
          <Btn label="거절" kind="line" onPress={() => setMode('decline')} style={{ flex: 1 }} />
        </View>
      </>
    );
  else if (v === 'quoted')
    footer = (
      <>
        {auth.demo ? (
          <View style={s.row}>
            <Btn
              label="시연: 손님 수락"
              onPress={() =>
                run(async () => {
                  const j = await demoQuoteAnswer(q.id, true);
                  if (j) router.replace({ pathname: '/job/[id]', params: { id: j.id } });
                })
              }
              style={{ flex: 1 }}
            />
            <Btn label="시연: 손님 거절" kind="line" onPress={() => run(() => demoQuoteAnswer(q.id, false))} style={{ flex: 1 }} />
          </View>
        ) : null}
        <View style={s.row}>
          <Btn label="견적 고쳐 보내기" kind="line" onPress={() => setMode('quote')} style={{ flex: 1 }} />
          <Btn label="견적 거두기" kind="line" onPress={() => setMode('decline')} style={{ flex: 1 }} />
        </View>
      </>
    );
  else if (v === 'accepted' && q.jobId) footer = <Btn label="맡은 일 보기" onPress={() => router.replace({ pathname: '/job/[id]', params: { id: q.jobId! } })} />;
  else if (v === 'expired')
    footer = <Btn label="견적 다시 보내기 (기한 새로)" kind="line" onPress={() => setMode('quote')} />;

  const photos = q.photos.map((uri, i) => ({ id: `${q.id}-${i}`, uri, kind: 'before' as const, at: q.createdAt }));
  const dayChips = Array.from({ length: 21 }, (_, i) => addDaysYmd(today, i));

  return (
    <Screen onRefresh={refresh} title="견적 요청" onBack={() => router.back()} footer={footer}>
      <Card>
        <View style={s.head}>
          <Pill text={QUOTE_LABEL[v]} tone={QUOTE_TONE[v]} />
          <Text style={s.title}>{q.title}</Text>
          {q.area ? <Text style={s.area}>{q.area}</Text> : null}
        </View>
        <Row k="요청" v={`${md(q.createdAt.slice(0, 10))} ${new Date(q.createdAt).toTimeString().slice(0, 5)}`} />
        {q.wantDate ? <Row k="원하는 시작" v={dateLabel(q.wantDate)} /> : null}
        <View style={s.cust}>
          <Text style={s.custT}>손님 {maskKrPhone(q.customerPhone)}</Text>
          {open || v === 'quoted' ? (
            <Pressable onPress={call} accessibilityRole="button" accessibilityLabel="손님에게 전화" hitSlop={8} style={s.callBtn}>
              <Text style={s.callT}>전화</Text>
            </Pressable>
          ) : null}
        </View>
      </Card>

      {q.detail || photos.length ? (
        <>
          <H>손님이 보낸 내용</H>
          {q.detail ? <Text style={s.detail}>{q.detail}</Text> : null}
          {photos.length ? <PhotoGrid photos={photos} /> : null}
        </>
      ) : null}

      {q.visit && (v === 'visit' || v === 'requested') && mode !== 'visit' ? (
        <Card tone="acc">
          <Text style={s.visitT}>{`${dateLabel(q.visit.date)} ${q.visit.time} 보러 가요`}</Text>
          {q.visit.note ? <Text style={s.visitN}>{q.visit.note}</Text> : null}
        </Card>
      ) : null}

      {(v === 'quoted' || v === 'accepted' || v === 'expired') && mode !== 'quote' ? (
        <>
          <H sub={q.quotedAt ? `${md(q.quotedAt.slice(0, 10))}에 보냄` : undefined}>보낸 견적</H>
          <Card>
            {q.items.map((l, i) => (
              <Row key={i} k={l.name} v={won(l.amount)} />
            ))}
            <View style={s.hr} />
            <Row k="합계" v={won(q.total ?? 0)} strong />
            {q.startDate ? <Row k="시작 예정" v={dateLabel(q.startDate)} tone="mut" /> : null}
            {q.days ? <Row k="걸리는 날" v={`${q.days}일`} tone="mut" /> : null}
            {q.validUntil ? <Row k="견적 유효" v={`${md(q.validUntil)}까지`} tone="mut" /> : null}
            {q.note ? <Text style={s.qNote}>{q.note}</Text> : null}
          </Card>
        </>
      ) : null}

      {v === 'declined' || v === 'cancelled' ? (
        <Note>{v === 'declined' ? `거절했어요${q.reason ? ` · ${q.reason}` : ''}` : `손님이 요청을 거뒀어요${q.reason ? ` · ${q.reason}` : ''}`}</Note>
      ) : null}

      {mode === 'visit' ? (
        <>
          <H sub="손님에게 문자로 알려요. 주소는 전화로 확인해 주세요.">보러 갈 날</H>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={s.wrapH}>
            {dayChips.map((d) => (
              <Chip key={d} text={dateLabel(d, true)} on={d === vDay} onPress={() => setVDay(d)} />
            ))}
          </ScrollView>
          <View style={s.wrap}>
            {TIMES.map((t) => (
              <Chip key={t} text={t} on={t === vTime} onPress={() => setVTime(t)} small />
            ))}
          </View>
          <Field label="손님에게 남길 말 (선택)" value={vNote} onChangeText={setVNote} maxLength={QUOTE_RULES.visitNote} placeholder="도착 10분 전에 전화드릴게요" />
        </>
      ) : null}

      {mode === 'quote' ? (
        <>
          <H sub="항목마다 금액을 적어요. 손님은 합계로 결제해요.">견적서</H>
          {profile.menu.length ? (
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={s.wrapH}>
              {profile.menu.slice(0, 12).map((m) => (
                <Chip key={m.id} text={`+ ${m.name}`} onPress={() => addFromMenu(m.name, m.price)} />
              ))}
            </ScrollView>
          ) : null}
          {lines.map((l, i) => (
            <View key={i} style={s.line}>
              <View style={{ flex: 1.4 }}>
                <Field label={`항목 ${i + 1}`} hideLabel value={l.name} onChangeText={(t) => setLine(i, { name: t })} maxLength={QUOTE_RULES.lineName} placeholder="예: 타일 시공" />
              </View>
              <View style={{ flex: 1 }}>
                <Field
                  label={`항목 ${i + 1} 금액`}
                  hideLabel
                  value={l.amount ? digits(l.amount).toLocaleString('ko-KR') : ''}
                  onChangeText={(t) => setLine(i, { amount: t.replace(/\D/g, '') })}
                  keyboardType="number-pad"
                  placeholder="0"
                  suffix="원"
                />
              </View>
              {lines.length > 1 ? (
                <Pressable onPress={() => setLines(lines.filter((_, k) => k !== i))} accessibilityRole="button" accessibilityLabel={`항목 ${i + 1} 지우기`} hitSlop={8} style={s.del}>
                  <Text style={s.delT}>✕</Text>
                </Pressable>
              ) : null}
            </View>
          ))}
          {lines.length < QUOTE_RULES.lines ? (
            <Pressable onPress={() => setLines([...lines, { name: '', amount: '' }])} accessibilityRole="button" style={s.addLine}>
              <Text style={s.addLineT}>+ 항목 추가</Text>
            </Pressable>
          ) : null}
          <View style={s.totalBox}>
            <Text style={s.totalK}>합계</Text>
            <Text style={s.totalV}>{won(total)}</Text>
          </View>

          <Text style={s.lbl}>시작 예정 (선택)</Text>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={s.wrapH}>
            <Chip text="정하지 않음" on={!start} onPress={() => setStart('')} />
            {Array.from({ length: 45 }, (_, i) => addDaysYmd(today, i + 1)).map((d) => (
              <Chip key={d} text={dateLabel(d, true)} on={d === start} onPress={() => setStart(d)} />
            ))}
          </ScrollView>
          <Field label="걸리는 날 (선택)" value={days} onChangeText={(t) => setDays(t.replace(/\D/g, '').slice(0, 3))} keyboardType="number-pad" placeholder="예: 5" suffix="일" />
          <Text style={s.lbl}>견적 유효기간</Text>
          <View style={s.wrap}>
            {QUOTE_RULES.validDays.map((d) => (
              <Chip key={d} text={`${d}일`} on={d === valid} onPress={() => setValid(d)} small />
            ))}
          </View>
          <Field label="안내 (선택)" value={note} onChangeText={setNote} maxLength={QUOTE_RULES.note} multiline placeholder="예: 자재 값이 바뀌면 시작 전에 먼저 말씀드려요." />
          {check.error && total > 0 ? <Note tone="err">{check.error}</Note> : null}
          <Note>보낸 뒤에도 손님이 수락하기 전까지는 고쳐 보낼 수 있어요. 수락한 뒤 더 드는 일은 추가 작업으로 손님 동의를 받아요.</Note>
        </>
      ) : null}

      {mode === 'decline' ? (
        <>
          <H>손님에게 보낼 까닭</H>
          <View style={s.wrap}>
            {DECLINE.map((r) => (
              <Chip key={r} text={r} on={reason === r && !own} onPress={() => { setReason(r); setOwn(''); }} />
            ))}
          </View>
          <Field label="직접 적기" value={own} onChangeText={setOwn} maxLength={QUOTE_RULES.reason} placeholder="손님에게 보낼 말" />
        </>
      ) : null}

    </Screen>
  );
}

function Chip({ text, on, onPress, small }: { text: string; on?: boolean; onPress: () => void; small?: boolean }) {
  return (
    <Pressable onPress={onPress} style={[s.chip, small && s.chipS, on && s.chipOn]} accessibilityRole="button" accessibilityState={{ selected: !!on }}>
      <Text style={[s.chipT, on && s.chipTOn]}>{text}</Text>
    </Pressable>
  );
}

const s = StyleSheet.create({
  head: { alignItems: 'flex-start', gap: 6, marginBottom: 6 },
  title: { fontSize: 20, fontWeight: '800', color: C.ink },
  area: { fontSize: 15, color: C.mut },
  cust: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 6 },
  custT: { fontSize: 14, color: C.ink, fontWeight: '700' },
  callBtn: { borderWidth: 1.5, borderColor: C.line, borderRadius: 999, paddingHorizontal: 14, paddingVertical: 6 },
  callT: { fontSize: 13, fontWeight: '800', color: C.ink },
  detail: { fontSize: 15, color: C.ink, lineHeight: 23 },
  visitT: { fontSize: 16, fontWeight: '800', color: C.accText },
  visitN: { fontSize: 14, color: C.ink, marginTop: 4 },
  hr: { height: StyleSheet.hairlineWidth, backgroundColor: C.line, marginVertical: 6 },
  qNote: { fontSize: 14, color: C.mut, marginTop: 8, lineHeight: 20 },
  row: { flexDirection: 'row', gap: 8 },
  wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  wrapH: { gap: 8, paddingRight: 8 },
  chip: { minHeight: 42, paddingHorizontal: 14, borderRadius: 12, borderWidth: 1.5, borderColor: C.line, justifyContent: 'center', backgroundColor: '#fff' },
  chipS: { width: '22.5%', paddingHorizontal: 0, alignItems: 'center' },
  chipOn: { borderColor: C.accText, backgroundColor: C.accSoft },
  chipT: { fontSize: 14, color: C.ink, fontWeight: '600' },
  chipTOn: { color: C.accText },
  line: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  del: { width: 28, alignItems: 'center' },
  delT: { fontSize: 16, color: C.mut },
  addLine: { alignSelf: 'flex-start', paddingVertical: 6 },
  addLineT: { fontSize: 14, fontWeight: '800', color: C.accText },
  totalBox: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', backgroundColor: C.soft, borderRadius: 12, paddingHorizontal: 14, paddingVertical: 12 },
  totalK: { fontSize: 15, fontWeight: '700', color: C.ink },
  totalV: { fontSize: 19, fontWeight: '800', color: C.ink, fontVariant: ['tabular-nums'] },
  lbl: { fontSize: 14, fontWeight: '700', color: C.ink, marginTop: 4 },
});
