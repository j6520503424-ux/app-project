import Ionicons from '@expo/vector-icons/Ionicons';
import {
  addDaysYmd, byTime, colors as C, dateLabel, fromYmd, Pill, QUOTE_LABEL, quoteHeadline, quoteOpen, quoteView, Screen, useMarket, weekday, withDefaults, ymd, type Booking, type MarketShop, type Quote,
} from '@matgim/core';
import { router } from 'expo-router';
import { useState } from 'react';
import { Image, Pressable, StyleSheet, Text, View } from 'react-native';

import { MY_BOOKING } from '@/features/booking';
import { QUOTE_TONE } from '@/features/quote';
import { run } from '@/features/notify';
import { Empty, IND_ICON } from '@/features/parts';

const UPCOMING: Booking['status'][] = ['proposed', 'requested', 'confirmed'];
const WD = ['일', '월', '화', '수', '목', '금', '토'];

/** 예약: 주간 날짜 줄(또는 월 달력)에서 날을 고르면 그날 예약을 시간 순 타임라인으로. 지난 예약은 아래에 접어 둔다. */
export default function Bookings() {
  const { bookings, shopOf, answerProposal, quotes, refresh } = useMarket();
  const openQ = quotes.filter((q) => quoteOpen(q));
  const [showQ, setShowQ] = useState(false);
  const doneQ = quotes.filter((q) => !quoteOpen(q));
  const today = ymd(new Date());
  const next = bookings.filter((b) => UPCOMING.includes(b.status)).sort(byTime);
  const past = bookings.filter((b) => !UPCOMING.includes(b.status)).sort((a, b) => byTime(b, a));
  const [day, setDay] = useState(next[0]?.date ?? today);
  const [view, setView] = useState<'week' | 'month'>('week');
  const [week, setWeek] = useState(() => weekStart(next[0]?.date ?? today));
  const [month, setMonth] = useState(() => (next[0]?.date ?? today).slice(0, 7));
  const [showPast, setShowPast] = useState(false);

  const mark = (d: string) => {
    const on = next.filter((b) => b.date === d);
    return on.some((b) => b.status === 'proposed') ? 'ask' : on.length ? 'on' : null;
  };
  const pick = (d: string) => {
    setDay(d);
    setWeek(weekStart(d));
    setMonth(d.slice(0, 7));
  };
  const list = next.filter((b) => b.date === day);
  const asks = next.filter((b) => b.status === 'proposed' && b.date !== day);
  const after = next.find((b) => b.date > day);

  return (
    <Screen onRefresh={refresh} tabs>
      <View style={s.head}>
        <Text style={s.h} accessibilityRole="header">
          예약
        </Text>
        <View style={s.toggle} accessibilityRole="tablist">
          {(['week', 'month'] as const).map((v) => (
            <Pressable key={v} onPress={() => setView(v)} style={[s.tg, view === v && s.tgOn]} accessibilityRole="tab" accessibilityState={{ selected: view === v }}>
              <Text style={[s.tgT, view === v && s.tgTOn]}>{v === 'week' ? '주' : '월'}</Text>
            </Pressable>
          ))}
        </View>
      </View>

      {view === 'week' ? (
        <View style={s.cal}>
          <Pressable onPress={() => setWeek(addDaysYmd(week, -7))} hitSlop={8} style={s.arrow} accessibilityRole="button" accessibilityLabel="지난주">
            <Ionicons name="chevron-back" size={18} color={C.mut} />
          </Pressable>
          {Array.from({ length: 7 }, (_, i) => addDaysYmd(week, i)).map((d) => (
            <Day key={d} d={d} on={d === day} today={d === today} mark={mark(d)} onPress={() => pick(d)} />
          ))}
          <Pressable onPress={() => setWeek(addDaysYmd(week, 7))} hitSlop={8} style={s.arrow} accessibilityRole="button" accessibilityLabel="다음 주">
            <Ionicons name="chevron-forward" size={18} color={C.mut} />
          </Pressable>
        </View>
      ) : (
        <Month month={month} setMonth={setMonth} day={day} today={today} mark={mark} pick={pick} />
      )}

      {asks.length ? (
        <Pressable onPress={() => pick(asks[0].date)} style={s.askBar} accessibilityRole="button">
          <Ionicons name="time" size={16} color={C.accText} />
          <Text style={s.askBarT} numberOfLines={1}>
            {dateLabel(asks[0].date, true)}에 시간 바꾸자는 제안 {asks.length}건이 있어요
          </Text>
          <Ionicons name="chevron-forward" size={16} color={C.accText} />
        </Pressable>
      ) : null}

      {openQ.length ? (
        <View style={{ gap: 6 }}>
          <Text style={s.qH}>견적 {openQ.length}</Text>
          <View style={s.box}>
            {openQ.map((q, i) => (
              <QuoteRow key={q.id} q={q} first={i === 0} name={shopOf(q.shopId)?.shop.name ?? '가게'} />
            ))}
          </View>
        </View>
      ) : null}

      <View style={s.dayHead}>
        <Text style={s.dayT}>{dateLabel(day)}</Text>
        {list.length ? <Text style={s.dayN}>총 {list.length}건</Text> : null}
      </View>

      {list.length ? (
        <View>
          {list.map((b, i) => {
            const m = shopOf(b.shopId);
            return m ? <Item key={b.id} b={b} m={m} last={i === list.length - 1} answer={(ok) => run(() => answerProposal(b.id, ok))} /> : null;
          })}
        </View>
      ) : (
        <View style={s.none}>
          <Text style={s.noneT}>이날은 예약이 없어요</Text>
          {after ? (
            <Pressable onPress={() => pick(after.date)} hitSlop={6} accessibilityRole="button">
              <Text style={s.link}>다음 예약 {dateLabel(after.date, true)} {after.time} ›</Text>
            </Pressable>
          ) : (
            <Pressable onPress={() => router.navigate('/find')} hitSlop={6} accessibilityRole="button">
              <Text style={s.link}>가게 찾아 예약하기 ›</Text>
            </Pressable>
          )}
        </View>
      )}

      {!next.length && !past.length ? (
        <Empty icon="calendar-outline" title="아직 예약이 없어요" sub="가게를 골라 원하는 시간에 예약해 보세요." />
      ) : null}

      {doneQ.length ? (
        <View style={{ gap: 8 }}>
          <Pressable onPress={() => setShowQ(!showQ)} style={s.pastBtn} accessibilityRole="button" accessibilityState={{ expanded: showQ }}>
            <Text style={s.pastT}>지난 견적 {doneQ.length}건</Text>
            <Ionicons name={showQ ? 'chevron-up' : 'chevron-down'} size={18} color={C.ink} />
          </Pressable>
          {showQ ? (
            <View style={s.box}>
              {doneQ.map((q, i) => (
                <QuoteRow key={q.id} q={q} first={i === 0} name={shopOf(q.shopId)?.shop.name ?? '가게'} />
              ))}
            </View>
          ) : null}
        </View>
      ) : null}

      {past.length ? (
        <View style={{ gap: 8 }}>
          <Pressable onPress={() => setShowPast(!showPast)} style={s.pastBtn} accessibilityRole="button" accessibilityState={{ expanded: showPast }}>
            <Text style={s.pastT}>지난 예약 {past.length}건</Text>
            <Ionicons name={showPast ? 'chevron-up' : 'chevron-down'} size={18} color={C.ink} />
          </Pressable>
          {showPast ? (
            <View style={s.box}>
              {past.map((b, i) => {
                const m = shopOf(b.shopId);
                if (!m) return null;
                const lab = MY_BOOKING[b.status];
                return (
                  <Pressable key={b.id} onPress={() => router.push({ pathname: '/booking/[id]', params: { id: b.id } })} style={[s.pr, i > 0 && s.line]} accessibilityRole="button" accessibilityLabel={`${dateLabel(b.date)} ${m.shop.name} ${lab.text}`}>
                    <Thumb m={m} size={44} round={12} dim />
                    <View style={{ flex: 1, minWidth: 0, gap: 3 }}>
                      <Text style={s.prT} numberOfLines={1}>
                        {dateLabel(b.date, true)} · {m.shop.name}
                      </Text>
                      <View style={{ flexDirection: 'row' }}>
                        <Pill text={lab.text} tone={lab.tone} />
                      </View>
                    </View>
                    <Pressable onPress={() => router.push({ pathname: '/shop/[id]', params: { id: m.shop.id } })} hitSlop={8} accessibilityRole="button" accessibilityLabel={`${m.shop.name} 다시 예약`}>
                      <Text style={s.link}>다시 예약 ›</Text>
                    </Pressable>
                  </Pressable>
                );
              })}
            </View>
          ) : null}
        </View>
      ) : null}
    </Screen>
  );
}

/** 그 주 월요일 */
const weekStart = (d: string) => addDaysYmd(d, -((fromYmd(d).getDay() + 6) % 7));

function Day({ d, on, today, mark, onPress }: { d: string; on: boolean; today: boolean; mark: 'ask' | 'on' | null; onPress: () => void }) {
  return (
    <Pressable onPress={onPress} style={[s.day, on && s.dayOn]} accessibilityRole="button" accessibilityState={{ selected: on }} accessibilityLabel={`${dateLabel(d)}${mark ? ' 예약 있음' : ''}`}>
      <Text style={[s.wd, today && !on && { color: C.accText }, on && { color: '#fff' }]}>{weekday(d)}</Text>
      <Text style={[s.dn, on && { color: '#fff' }]}>{fromYmd(d).getDate()}</Text>
      <View style={[s.dot, mark === 'on' && { backgroundColor: on ? '#fff' : C.acc }, mark === 'ask' && { backgroundColor: on ? '#ffd8c2' : '#d9480f' }]} />
    </Pressable>
  );
}

function Month({ month, setMonth, day, today, mark, pick }: { month: string; setMonth: (m: string) => void; day: string; today: string; mark: (d: string) => 'ask' | 'on' | null; pick: (d: string) => void }) {
  const first = fromYmd(month + '-01');
  const lead = first.getDay();
  const days = new Date(first.getFullYear(), first.getMonth() + 1, 0).getDate();
  const cells = [...Array<null>(lead).fill(null), ...Array.from({ length: days }, (_, i) => ymd(new Date(first.getFullYear(), first.getMonth(), i + 1)))];
  const shift = (n: number) => setMonth(ymd(new Date(first.getFullYear(), first.getMonth() + n, 1)).slice(0, 7));
  return (
    <View style={s.month}>
      <View style={s.mHead}>
        <Pressable onPress={() => shift(-1)} hitSlop={8} accessibilityRole="button" accessibilityLabel="지난달">
          <Ionicons name="chevron-back" size={20} color={C.ink} />
        </Pressable>
        <Text style={s.mT}>
          {first.getFullYear()}년 {first.getMonth() + 1}월
        </Text>
        <Pressable onPress={() => shift(1)} hitSlop={8} accessibilityRole="button" accessibilityLabel="다음 달">
          <Ionicons name="chevron-forward" size={20} color={C.ink} />
        </Pressable>
      </View>
      <View style={s.mGrid}>
        {WD.map((w, i) => (
          <Text key={w} style={[s.mWd, i === 0 && { color: '#e03131' }]}>
            {w}
          </Text>
        ))}
        {cells.map((d, i) => {
          if (!d) return <View key={'x' + i} style={s.mCell} />;
          const on = d === day;
          const mk = mark(d);
          return (
            <Pressable key={d} onPress={() => pick(d)} style={s.mCell} accessibilityRole="button" accessibilityState={{ selected: on }} accessibilityLabel={`${dateLabel(d)}${mk ? ' 예약 있음' : ''}`}>
              <View style={[s.mNum, on && s.mNumOn]}>
                <Text style={[s.mNumT, d === today && !on && { color: C.accText, fontWeight: '800' }, on && { color: '#fff' }]}>{fromYmd(d).getDate()}</Text>
              </View>
              <View style={[s.dot, mk === 'on' && { backgroundColor: C.acc }, mk === 'ask' && { backgroundColor: '#d9480f' }]} />
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

function Thumb({ m, size, round, dim }: { m: MarketShop; size: number; round: number; dim?: boolean }) {
  const uri = withDefaults(m.shop.profile).coverUri;
  return (
    <View style={[s.th, { width: size, height: size, borderRadius: round }]}>
      {uri ? <Image source={{ uri }} style={[s.thImg, dim && { opacity: 0.6 }]} accessibilityIgnoresInvertColors /> : <Ionicons name={IND_ICON[m.shop.industry]} size={20} color={C.accText} />}
    </View>
  );
}

function Item({ b, m, last, answer }: { b: Booking; m: MarketShop; last: boolean; answer: (ok: boolean) => void }) {
  const lab = MY_BOOKING[b.status];
  const ask = b.status === 'proposed' && b.proposed;
  return (
    <View style={s.item}>
      <View style={s.rail}>
        <Text style={s.time}>{b.time}</Text>
        <View style={[s.railDot, ask ? { backgroundColor: '#d9480f' } : null]} />
        {!last ? <View style={s.railLine} /> : null}
      </View>
      <Pressable
        onPress={() => router.push({ pathname: '/booking/[id]', params: { id: b.id } })}
        style={({ pressed }) => [s.card, ask && s.cardAsk, pressed && { opacity: 0.9 }]}
        accessibilityRole="button"
        accessibilityLabel={`${b.time} ${m.shop.name} ${b.service} ${lab.text}`}>
        <View style={s.cardRow}>
          <Thumb m={m} size={52} round={26} />
          <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
            <Text style={s.shop} numberOfLines={1}>
              {m.shop.name}
            </Text>
            <Text style={s.svc} numberOfLines={1}>
              {b.service}
            </Text>
            <View style={{ flexDirection: 'row', marginTop: 2 }}>
              <Pill text={lab.text} tone={lab.tone} />
            </View>
          </View>
        </View>
        {ask ? (
          <View style={s.ask}>
            <Text style={s.askT}>
              사장님이 <Text style={s.askStrong}>{b.proposed!.date === b.date ? '' : dateLabel(b.proposed!.date, true) + ' '}{b.proposed!.time}</Text>은 어떠냐고 해요
            </Text>
            {b.reason ? <Text style={s.askR}>“{b.reason}”</Text> : null}
            <View style={s.askBtns}>
              <Pressable onPress={() => answer(true)} style={[s.btn, s.btnOn]} accessibilityRole="button" accessibilityLabel={`${b.proposed!.time}로 바꾸기 수락`}>
                <Text style={[s.btnT, { color: '#fff' }]}>수락</Text>
              </Pressable>
              <Pressable onPress={() => answer(false)} style={s.btn} accessibilityRole="button" accessibilityLabel="시간 변경 거절">
                <Text style={s.btnT}>거절</Text>
              </Pressable>
            </View>
          </View>
        ) : null}
      </Pressable>
    </View>
  );
}

function QuoteRow({ q, first, name }: { q: Quote; first: boolean; name: string }) {
  const v = quoteView(q);
  return (
    <Pressable onPress={() => router.push({ pathname: '/quote/[id]', params: { id: q.id } })} style={[s.pr, !first && s.line]} accessibilityRole="button" accessibilityLabel={`${name} ${q.title} ${QUOTE_LABEL[v]}`}>
      <View style={{ flex: 1, minWidth: 0, gap: 3 }}>
        <Text style={s.prT} numberOfLines={1}>
          {q.title} · {name}
        </Text>
        <Text style={s.qS} numberOfLines={2}>
          {quoteHeadline(q, name)}
        </Text>
      </View>
      <Pill text={QUOTE_LABEL[v]} tone={QUOTE_TONE[v]} />
    </Pressable>
  );
}

const s = StyleSheet.create({
  qH: { fontSize: 15, fontWeight: '800', color: C.ink },
  qS: { fontSize: 13, color: C.mut, lineHeight: 18 },
  head: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  h: { fontSize: 26, fontWeight: '800', color: C.ink, letterSpacing: -0.5 },
  toggle: { flexDirection: 'row', backgroundColor: C.soft, borderRadius: 99, padding: 3 },
  tg: { paddingHorizontal: 14, paddingVertical: 6, borderRadius: 99 },
  tgOn: { backgroundColor: '#fff', shadowColor: '#000', shadowOpacity: 0.08, shadowRadius: 4, shadowOffset: { width: 0, height: 1 } },
  tgT: { fontSize: 13, fontWeight: '700', color: C.mut },
  tgTOn: { color: C.ink },
  cal: { flexDirection: 'row', alignItems: 'center', backgroundColor: '#fff', borderWidth: 1, borderColor: C.line, borderRadius: 18, paddingVertical: 8, paddingHorizontal: 2 },
  arrow: { width: 20, alignItems: 'center' },
  day: { flex: 1, alignItems: 'center', gap: 3, paddingVertical: 8, borderRadius: 14 },
  dayOn: { backgroundColor: C.ink },
  wd: { fontSize: 12, color: C.mut, fontWeight: '600' },
  dn: { fontSize: 17, color: C.ink, fontWeight: '800' },
  dot: { width: 5, height: 5, borderRadius: 3, backgroundColor: 'transparent' },
  month: { backgroundColor: '#fff', borderWidth: 1, borderColor: C.line, borderRadius: 18, padding: 12, gap: 8 },
  mHead: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 4 },
  mT: { fontSize: 16, fontWeight: '800', color: C.ink },
  mGrid: { flexDirection: 'row', flexWrap: 'wrap' },
  mWd: { width: `${100 / 7}%`, textAlign: 'center', fontSize: 12, color: C.mut, fontWeight: '600', paddingBottom: 6 },
  mCell: { width: `${100 / 7}%`, alignItems: 'center', gap: 2, paddingVertical: 3 },
  mNum: { width: 32, height: 32, borderRadius: 16, alignItems: 'center', justifyContent: 'center' },
  mNumOn: { backgroundColor: C.ink },
  mNumT: { fontSize: 14, color: C.ink, fontWeight: '600' },
  askBar: { flexDirection: 'row', alignItems: 'center', gap: 6, backgroundColor: C.accSoft, borderRadius: 12, paddingHorizontal: 12, paddingVertical: 10 },
  askBarT: { flex: 1, fontSize: 13, fontWeight: '700', color: C.accText },
  dayHead: { flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between', marginTop: 4 },
  dayT: { fontSize: 19, fontWeight: '800', color: C.ink, letterSpacing: -0.3 },
  dayN: { fontSize: 13, color: C.mut, fontWeight: '600' },
  item: { flexDirection: 'row', gap: 10 },
  rail: { width: 46, alignItems: 'flex-end', paddingTop: 18 },
  time: { fontSize: 13, fontWeight: '800', color: C.ink },
  railDot: { position: 'absolute', right: -9, top: 22, width: 8, height: 8, borderRadius: 4, backgroundColor: C.acc },
  railLine: { position: 'absolute', right: -6, top: 32, bottom: -4, width: 2, backgroundColor: C.line },
  card: { flex: 1, backgroundColor: '#fff', borderWidth: 1, borderColor: C.line, borderRadius: 18, padding: 12, marginLeft: 8, marginBottom: 10, gap: 10 },
  cardAsk: { borderColor: '#ffc9a8' },
  cardRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  th: { overflow: 'hidden', backgroundColor: C.accSoft, alignItems: 'center', justifyContent: 'center' },
  thImg: { width: '100%', height: '100%' },
  shop: { fontSize: 15, fontWeight: '800', color: C.ink },
  svc: { fontSize: 13, color: C.mut },
  ask: { backgroundColor: C.accSoft, borderRadius: 12, padding: 10, gap: 6 },
  askT: { fontSize: 13, color: C.ink },
  askStrong: { fontWeight: '800', color: C.accText },
  askR: { fontSize: 12, color: C.mut },
  askBtns: { flexDirection: 'row', gap: 8 },
  btn: { flex: 1, height: 38, borderRadius: 10, borderWidth: 1, borderColor: C.line, backgroundColor: '#fff', alignItems: 'center', justifyContent: 'center' },
  btnOn: { backgroundColor: C.acc, borderColor: C.acc },
  btnT: { fontSize: 14, fontWeight: '800', color: C.ink },
  none: { backgroundColor: C.soft, borderRadius: 14, padding: 16, gap: 6, alignItems: 'center' },
  noneT: { fontSize: 14, color: C.mut },
  link: { fontSize: 13, fontWeight: '700', color: C.accText },
  pastBtn: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', backgroundColor: C.soft, borderRadius: 14, paddingHorizontal: 14, paddingVertical: 13, marginTop: 6 },
  pastT: { fontSize: 15, fontWeight: '700', color: C.ink },
  box: { backgroundColor: '#fff', borderWidth: 1, borderColor: C.line, borderRadius: 16, paddingHorizontal: 12 },
  line: { borderTopWidth: 1, borderTopColor: C.line },
  pr: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 11 },
  prT: { fontSize: 14, fontWeight: '700', color: C.ink },
});
