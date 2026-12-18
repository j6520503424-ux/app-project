import {
  addDaysYmd, BLOCK_REASONS, Btn, Card, colors as C, dateLabel, Field, H, holding, hoursOn, Note, Screen, toHm, toMin, useBiz, ymd,
} from '@matgim/core';
import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import { BookingCard } from '@/features/booking-card';
import { run, toast } from '@/features/notify';

/** 시간 막기: 그날 하루 또는 몇 시부터 몇 시까지 예약을 안 받는다. 이미 잡힌 예약은 그대로 둔다. */
export default function BookingBlock() {
  const p = useLocalSearchParams<{ date?: string; from?: string }>();
  const { profile, bookings, addBlock, removeBlock } = useBiz();
  const today = ymd(new Date());
  const r = profile.booking;
  const [date, setDate] = useState(p.date && p.date >= today ? p.date : today);
  const [whole, setWhole] = useState(!p.from);
  const [from, setFrom] = useState(p.from ?? '');
  const [to, setTo] = useState(p.from ? toHm(toMin(p.from) + 60) : '');
  const [reason, setReason] = useState(BLOCK_REASONS[0]);
  const [own, setOwn] = useState('');
  const [busy, setBusy] = useState(false);

  const days = Array.from({ length: r.days }, (_, i) => addDaysYmd(today, i));
  const h = hoursOn(profile, date);
  const times: string[] = [];
  if (h) for (let m = h.open; m <= h.close; m += r.slot) times.push(toHm(m));
  const okRange = whole || (!!from && !!to && from < to);
  const a = whole ? 0 : toMin(from || '00:00');
  const z = whole ? 24 * 60 : toMin(to || '00:00');
  const hit = okRange
    ? [...new Map(holding(bookings, date, r.slot).filter((x) => x.start < z && a < x.end && x.b.status !== 'done').map((x) => [x.b.id, x.b])).values()]
    : [];
  const upcoming = profile.blocks.filter((k) => k.date >= today);
  const why = own.trim() || reason;

  return (
    <Screen
      title="시간 막기"
      onBack={() => router.back()}
      footer={
        <Btn
          label={okRange ? `${dateLabel(date, true)} ${whole ? '하루' : `${from}~${to}`} 막기` : '시간을 골라 주세요'}
          disabled={!okRange || !h}
          busy={busy}
          onPress={async () => {
            setBusy(true);
            const ok = await run(() => addBlock({ date, from: whole ? '' : from, to: whole ? '' : to, reason: why }));
            setBusy(false);
            if (ok) {
              toast('그 시간은 예약을 안 받아요');
              router.back();
            }
          }}
        />
      }>
      <Note>막은 시간에는 손님이 예약할 수 없어요. 손님에게는 ‘예약 마감’으로만 보이고 이유는 안 보여요.</Note>

      <H>날짜</H>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={s.wrapH}>
        {days.map((d) => (
          <Chip key={d} text={dateLabel(d, true)} on={date === d} off={!hoursOn(profile, d)} onPress={() => setDate(d)} />
        ))}
      </ScrollView>
      {!h ? <Note tone="err">쉬는 날이라 막을 필요가 없어요.</Note> : null}

      {h ? (
        <>
          <H>얼마나 막을까요?</H>
          <View style={s.row}>
            <Chip text="하루 종일" on={whole} onPress={() => setWhole(true)} grow />
            <Chip text="시간 정하기" on={!whole} onPress={() => setWhole(false)} grow />
          </View>
          {!whole ? (
            <>
              <Text style={s.k}>시작</Text>
              <View style={s.wrap}>
                {times.slice(0, -1).map((t) => (
                  <Chip key={t} text={t} on={from === t} small onPress={() => { setFrom(t); if (!to || to <= t) setTo(toHm(toMin(t) + 60 > (h?.close ?? 0) ? h!.close : toMin(t) + 60)); }} />
                ))}
              </View>
              <Text style={s.k}>끝</Text>
              <View style={s.wrap}>
                {times.filter((t) => !from || t > from).map((t) => (
                  <Chip key={t} text={t} on={to === t} small onPress={() => setTo(t)} />
                ))}
              </View>
            </>
          ) : null}

          <H sub="사장님만 봐요.">이유</H>
          <View style={s.wrap}>
            {BLOCK_REASONS.map((x) => (
              <Chip key={x} text={x} on={reason === x && !own.trim()} onPress={() => { setReason(x); setOwn(''); }} />
            ))}
          </View>
          <Field label="직접 쓰기 (선택)" value={own} onChangeText={setOwn} placeholder="예: 장비 수리" maxLength={40} />

          {hit.length ? (
            <>
              <H sub="막아도 이 예약들은 그대로 남아요. 못 하게 되면 예약을 눌러 취소하거나 시간을 바꿔 주세요.">{`이 시간에 잡힌 예약 ${hit.length}`}</H>
              {hit.map((b) => (
                <BookingCard key={b.id} b={b} />
              ))}
            </>
          ) : null}
        </>
      ) : null}

      {upcoming.length ? (
        <>
          <H>막아 둔 시간</H>
          {upcoming.map((k) => (
            <Card key={k.id} tone="soft">
              <View style={s.blk}>
                <Text style={s.blkT}>
                  {dateLabel(k.date, true)} · {k.from ? `${k.from}~${k.to}` : '하루 종일'} · {k.reason}
                </Text>
                <Pressable onPress={() => run(async () => { await removeBlock(k.id); toast('다시 예약을 받아요'); })} accessibilityRole="button" accessibilityLabel="막은 시간 풀기" hitSlop={8}>
                  <Text style={s.x}>풀기</Text>
                </Pressable>
              </View>
            </Card>
          ))}
        </>
      ) : null}
    </Screen>
  );
}

function Chip({ text, on, onPress, small, grow, off }: { text: string; on: boolean; onPress: () => void; small?: boolean; grow?: boolean; off?: boolean }) {
  return (
    <Pressable onPress={onPress} style={[s.chip, small && s.chipS, grow && { flex: 1, alignItems: 'center' }, on && s.chipOn]} accessibilityRole="button" accessibilityState={{ selected: on }}>
      <Text style={[s.chipT, off && !on && { color: '#9a9da5' }, on && s.chipTOn]}>{text}</Text>
    </Pressable>
  );
}

const s = StyleSheet.create({
  row: { flexDirection: 'row', gap: 8 },
  k: { fontSize: 13, color: C.mut, fontWeight: '600' },
  wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  wrapH: { gap: 8, paddingRight: 8 },
  chip: { minHeight: 42, paddingHorizontal: 14, borderRadius: 12, borderWidth: 1.5, borderColor: C.line, justifyContent: 'center' },
  chipS: { width: '22.5%', paddingHorizontal: 0, alignItems: 'center' },
  chipOn: { borderColor: C.accText, backgroundColor: C.accSoft },
  chipT: { fontSize: 14, color: C.ink, fontWeight: '600' },
  chipTOn: { color: C.accText },
  blk: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  blkT: { flex: 1, fontSize: 14, color: C.ink },
  x: { fontSize: 14, fontWeight: '700', color: C.accText },
});
