import {
  addDaysYmd, Btn, colors as C, dateLabel, dayBlocked, Field, fromYmd, hoursOn, industryOf, priceText, Screen, slotsFor, timeRange, useMarket, weekday, withDefaults, won, ymd, josa,
} from '@matgim/core';
import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import { run } from '@/features/notify';
import { Empty } from '@/features/parts';

/** 예약하기 (빈 시간이면 바로 확정): 작업 → 날짜 → 시간 → 맡길 것 → 요청사항. 빈 시간만 고를 수 있다. */
const dur = (m: number) => (m < 60 ? `${m}분` : m % 60 ? `${Math.floor(m / 60)}시간 ${m % 60}분` : `${m / 60}시간`);

export default function Book() {
  const p = useLocalSearchParams<{ id: string; menu?: string; item?: string; change?: string }>();
  const { shopOf, jobs, bookings, book, reschedule } = useMarket();
  const m = shopOf(p.id);
  // 시간 바꾸기: 그 예약의 작업 · 맡길 것은 그대로, 날짜 · 시간만 다시 고른다
  const orig = p.change ? bookings.find((b) => b.id === p.change) : undefined;
  const prof = withDefaults(m?.shop.profile);
  const ind = industryOf(m?.shop.industry);
  const [menuId, setMenuId] = useState<string | undefined>(orig?.menuId ?? p.menu ?? prof.menu.find((x) => x.price > 0)?.id);
  const menu = prof.menu.find((x) => x.id === menuId);
  const days = Array.from({ length: prof.booking.days }, (_, i) => addDaysYmd(ymd(new Date()), i));
  const slotsOf = (d: string) => (m && menu ? slotsFor(prof, d, m.bookings, { minutes: menu.minutes, exceptId: orig?.id, seat: menu.seat, drop: menu.drop }) : []);
  const firstOpen = days.find((d) => slotsOf(d).some((x) => x.left > 0));
  const [date, setDate] = useState<string | undefined>(firstOpen);
  const [time, setTime] = useState<string | undefined>();
  // 전에 이 업종에 맡긴 것이 있으면 채워 둔다
  const mine = [...jobs.map((j) => ({ shopId: j.shopId, item: j.item, at: j.createdAt })), ...bookings.map((b) => ({ shopId: b.shopId, item: b.item, at: b.createdAt }))]
    .filter((x) => shopOf(x.shopId)?.shop.industry === m?.shop.industry)
    .sort((a, b) => b.at.localeCompare(a.at));
  const known = [...new Set(mine.map((x) => x.item))].slice(0, 4);
  const [item, setItem] = useState(orig?.item ?? p.item ?? known[0] ?? '');
  const [request, setRequest] = useState(orig?.request ?? '');
  const [busy, setBusy] = useState(false);
  if (!m) return <Screen onBack={() => router.back()} title="예약"><Empty icon="storefront-outline" title="가게를 찾지 못했어요" /></Screen>;

  const slots = date ? slotsOf(date).filter((x) => x.why !== 'past' && x.why !== 'break' && x.why !== 'close') : [];
  const ready = !!menu && !!date && !!time && !!item.trim();
  const submit = () =>
    run(async () => {
      if (!menu || !date || !time) return;
      setBusy(true);
      try {
        if (orig) {
          await reschedule(orig.id, date, time);
          router.back();
          return;
        }
        const b = await book({ shopId: m.shop.id, menuId: menu.id, date, time, item, request });
        router.replace({ pathname: '/booking/[id]', params: { id: b.id, fresh: '1' } });
      } finally {
        setBusy(false);
      }
    });

  return (
    <Screen
      onBack={() => router.back()}
      title={orig ? '예약 시간 바꾸기' : `${m.shop.name} 예약`}
      footer={<Btn label={ready ? `${dateLabel(date!, true)} ${time} ${orig ? '으로 바꾸기' : '예약하기'}` : !time ? '시간을 골라 주세요' : `${josa(ind.itemLabel, '을', '를')} 적어 주세요`} onPress={submit} disabled={!ready} busy={busy} />}>
      {orig ? (
        <View style={s.chg}>
          <Text style={s.chgK}>지금 예약</Text>
          <Text style={s.chgV}>
            {dateLabel(orig.date, true)} {orig.time} · {orig.service}
          </Text>
          <Text style={s.small}>비어 있는 시간을 고르면 바로 그 시간으로 확정돼요. 원래 시간은 비워져요.</Text>
        </View>
      ) : null}
      {orig ? null : <Text style={s.h}>작업</Text>}
      <View style={[{ gap: 6 }, orig && { display: 'none' }]} accessibilityRole="radiogroup">
        {prof.menu.map((x) => {
          const on = x.id === menuId;
          return (
            <Pressable
              key={x.id}
              onPress={() => {
                setMenuId(x.id);
                setTime(undefined);
              }}
              style={[s.menu, on && s.menuOn]}
              accessibilityRole="radio"
              accessibilityState={{ checked: on }}>
              <View style={[s.radio, on && s.radioOn]}>{on ? <View style={s.radioDot} /> : null}</View>
              <Text style={s.menuN} numberOfLines={1}>
                {x.name}
              </Text>
              <Text style={s.menuP}>
                {x.price ? priceText(x) : '무료'}
                {x.drop ? <Text style={s.menuM}> · {x.readyDays ? `보통 ${x.readyDays}일` : '맡겨 두기'}</Text> : x.minutes && x.minutes < 24 * 60 ? <Text style={s.menuM}> · {dur(x.minutes)}</Text> : null}
              </Text>
            </Pressable>
          );
        })}
      </View>

      <Text style={s.h}>날짜</Text>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8, paddingRight: 20 }}>
        {days.map((d) => {
          const closed = !hoursOn(prof, d);
          const full = !closed && (!!dayBlocked(prof, d) || !slotsOf(d).some((x) => x.left > 0));
          const on = d === date;
          const dt = fromYmd(d);
          const off = closed || full;
          return (
            <Pressable
              key={d}
              disabled={off}
              onPress={() => {
                setDate(d);
                setTime(undefined);
              }}
              style={[s.day, on && s.dayOn, off && s.dayOff]}
              accessibilityRole="radio"
              accessibilityState={{ checked: on, disabled: off }}
              accessibilityLabel={`${dateLabel(d)}${closed ? ' 휴무' : full ? ' 마감' : ''}`}>
              <Text style={[s.dayW, on && s.dayTOn, dt.getDay() === 0 && !on && { color: '#e03131' }]}>{d === ymd(new Date()) ? '오늘' : weekday(d)}</Text>
              <Text style={[s.dayN, on && s.dayTOn]}>{dt.getDate()}</Text>
              <Text style={[s.dayS, on && s.dayTOn]}>{closed ? '휴무' : full ? '마감' : ' '}</Text>
            </Pressable>
          );
        })}
      </ScrollView>

      <Text style={s.h}>시간{date ? <Text style={s.hSub}>  {dateLabel(date)}</Text> : null}</Text>
      {!menu ? (
        <Text style={s.small}>작업을 먼저 골라 주세요.</Text>
      ) : slots.length ? (
        <View style={s.slots} accessibilityRole="radiogroup">
          {slots.map((x) => {
            const on = x.time === time;
            const off = x.left <= 0;
            return (
              <Pressable key={x.time} disabled={off} onPress={() => setTime(x.time)} style={[s.slot, on && s.slotOn, off && s.slotOff]} accessibilityRole="radio" accessibilityState={{ checked: on, disabled: off }} accessibilityLabel={`${x.time}${off ? ' 마감' : ''}`}>
                <Text style={[s.slotT, on && { color: '#fff' }, off && s.slotTOff]}>{x.time}</Text>
                {off ? <Text style={s.slotS}>마감</Text> : null}
              </Pressable>
            );
          })}
        </View>
      ) : (
        <Text style={s.small}>이날은 예약할 수 있는 시간이 없어요. 다른 날을 골라 주세요.</Text>
      )}
      {menu && time ? (
        <Text style={s.small}>
          {menu.drop ? `${time}에 맡기고 가요${menu.readyDays ? ` · 보통 ${menu.readyDays}일 걸려요 (끝나면 알려 드려요)` : ' · 끝나면 알려 드려요'}` : `${timeRange(time, menu.minutes)} 동안 맡겨요 (예상)`}
        </Text>
      ) : null}

      {orig ? null : (
        <>
          <Field label={`맡길 ${ind.itemLabel}`} value={item} onChangeText={setItem} placeholder={`예: ${ind.itemHint}`} maxLength={40} />
          {known.length ? (
            <View style={s.known}>
              <Text style={s.knownK}>전에 맡긴 것</Text>
              {known.map((k) => (
                <Pressable key={k} onPress={() => setItem(k)} style={[s.knownC, item === k && s.knownOn]} accessibilityRole="button" accessibilityLabel={`${k} 채우기`}>
                  <Text style={[s.knownT, item === k && { color: '#fff' }]} numberOfLines={1}>
                    {k}
                  </Text>
                </Pressable>
              ))}
            </View>
          ) : null}
          <Field label="사장님께 (선택)" value={request} onChangeText={setRequest} placeholder="예: 시트에 커피 얼룩이 있어요" maxLength={120} multiline />
        </>
      )}

      {menu ? (
        <View style={s.sum}>
          <View style={s.sumRow}>
            <Text style={s.sumK}>{menu.name}</Text>
            <Text style={s.sumV}>{menu.price ? priceText(menu) : '무료'}</Text>
          </View>
          <Text style={s.small}>
            결제는 다 끝나고 앱에서 해요. 빈 시간이라 누르면 바로 확정돼요.
            {menu.from ? ` 보고 나서 금액이 ${won(menu.price)}보다 늘 수 있어요.` : ''}
          </Text>
        </View>
      ) : null}
    </Screen>
  );
}

const s = StyleSheet.create({
  chg: { backgroundColor: C.accSoft, borderRadius: 14, padding: 14, gap: 4 },
  chgK: { fontSize: 12, fontWeight: '700', color: C.accText },
  chgV: { fontSize: 16, fontWeight: '800', color: C.ink },
  known: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 6, marginTop: -6 },
  knownK: { fontSize: 12, color: C.mut, marginRight: 2 },
  knownC: { maxWidth: 200, borderRadius: 99, borderWidth: 1, borderColor: C.line, paddingHorizontal: 11, paddingVertical: 6 },
  knownOn: { backgroundColor: C.ink, borderColor: C.ink },
  knownT: { fontSize: 13, color: C.ink, fontWeight: '600' },
  h: { fontSize: 16, fontWeight: '800', color: C.ink, marginTop: 6 },
  hSub: { fontSize: 13, fontWeight: '600', color: C.mut },
  menu: { flexDirection: 'row', alignItems: 'center', gap: 10, borderWidth: 1, borderColor: C.line, borderRadius: 12, paddingHorizontal: 12, paddingVertical: 11 },
  menuOn: { borderColor: C.acc, backgroundColor: C.accSoft },
  radio: { width: 18, height: 18, borderRadius: 9, borderWidth: 2, borderColor: '#c4c6cc', alignItems: 'center', justifyContent: 'center' },
  radioOn: { borderColor: C.acc },
  radioDot: { width: 8, height: 8, borderRadius: 4, backgroundColor: C.acc },
  menuN: { flex: 1, fontSize: 14, fontWeight: '700', color: C.ink },
  menuP: { fontSize: 14, fontWeight: '800', color: C.ink },
  menuM: { fontSize: 12, fontWeight: '500', color: C.mut },
  day: { width: 54, paddingVertical: 8, borderRadius: 14, borderWidth: 1, borderColor: C.line, alignItems: 'center', gap: 1 },
  dayOn: { backgroundColor: C.ink, borderColor: C.ink },
  dayOff: { backgroundColor: C.soft, borderColor: C.soft },
  dayW: { fontSize: 12, color: C.mut, fontWeight: '600' },
  dayN: { fontSize: 18, fontWeight: '800', color: C.ink },
  dayS: { fontSize: 10, color: '#9a9da5' },
  dayTOn: { color: '#fff' },
  slots: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  slot: { width: '23%', height: 48, borderRadius: 12, borderWidth: 1, borderColor: C.line, alignItems: 'center', justifyContent: 'center' },
  slotOn: { backgroundColor: C.acc, borderColor: C.acc },
  slotOff: { backgroundColor: C.soft, borderColor: C.soft },
  slotT: { fontSize: 15, fontWeight: '700', color: C.ink },
  slotTOff: { color: '#b4b6bc', fontSize: 13 },
  slotS: { fontSize: 10, color: '#b4b6bc' },
  small: { fontSize: 12, color: C.mut, lineHeight: 18 },
  sum: { backgroundColor: C.soft, borderRadius: 14, padding: 14, gap: 6 },
  sumRow: { flexDirection: 'row', justifyContent: 'space-between' },
  sumK: { fontSize: 15, fontWeight: '700', color: C.ink },
  sumV: { fontSize: 15, fontWeight: '800', color: C.ink },
});
