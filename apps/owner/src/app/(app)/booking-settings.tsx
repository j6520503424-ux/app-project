import { Btn, Card, Chips, colors as C, Field, H, MAX_SEATS, Note, NOSHOW_LIMIT, quoteOn, Screen, seatDefault, seatsOf, useBiz, type BookingRules, type Seat } from '@matgim/core';
import Ionicons from '@expo/vector-icons/Ionicons';
import { router } from 'expo-router';
import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { run, toast } from '@/features/notify';

export default function BookingSettings() {
  const { profile, saveProfile, shop } = useBiz();
  const sd = seatDefault(shop?.industry);
  const [r, setR] = useState<BookingRules>(() =>
    profile.booking.seats?.length
      ? profile.booking
      : { ...profile.booking, seats: [{ id: 'main', name: sd.name, count: Math.max(1, profile.booking.capacity || sd.count), ...(sd.dayCap ? { dayCap: sd.dayCap } : {}) }] },
  );
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const [quote, setQuote] = useState(() => quoteOn(shop));
  const set = (p: Partial<BookingRules>) => setR({ ...r, ...p });
  const seats = seatsOf(r);
  const setSeat = (id: string, p: Partial<Seat>) => {
    setErr('');
    set({ seats: seats.map((x) => (x.id === id ? { ...x, ...p } : x)) });
  };
  return (
    <Screen
      title="예약 설정"
      onBack={() => router.back()}
      footer={
        <Btn
          label="저장"
          busy={busy}
          onPress={async () => {
            const clean = seats.map((x) => ({ ...x, name: x.name.trim() }));
            if (clean.some((x) => !x.name)) return setErr('자리 이름을 적어 주세요. 예: 리프트, 세차 베이, 미용사');
            if (new Set(clean.map((x) => x.name)).size < clean.length) return setErr('자리 이름이 겹쳐요. 다르게 적어 주세요.');
            setBusy(true);
            const ok = await run(() => saveProfile({ booking: { ...r, seats: clean, capacity: Math.min(10, clean[0].count) }, quote }));
            setBusy(false);
            if (ok) {
      toast('예약 받는 방법을 저장했어요');
      router.back();
    }
          }}
        />
      }>
      <Card tone="acc">
        <Text style={s.autoT}>맡김 예약은 빈 시간이면 바로 확정돼요</Text>
        <Text style={s.autoB}>영업시간 안, 비어 있는 시간에만 예약이 들어와요. 손님이 답을 기다리다 떠나지 않게 하려는 거예요.</Text>
        <Text style={s.autoB}>안 되는 날·시간은 아래 ‘시간 막기’로 미리 막아 두세요. 들어온 예약도 사정이 생기면 시간 바꾸기·취소를 할 수 있어요.</Text>
      </Card>

      <H sub="손님이 고를 수 있는 시간 간격이에요.">시간 간격</H>
      <Chips options={[15, 30, 60].map((n) => ({ value: String(n), label: `${n}분` }))} value={String(r.slot)} onChange={(v) => set({ slot: Number(v) })} />

      <H sub={sd.hint}>우리 가게 자리</H>
      {seats.map((x, i) => (
        <Card key={x.id}>
          <View style={s.seatTop}>
            <View style={{ flex: 1 }}>
              <Field label={i === 0 ? '자리 이름' : `자리 이름 ${i + 1}`} value={x.name} onChangeText={(v) => setSeat(x.id, { name: v.slice(0, 12) })} placeholder={`예: ${sd.name}`} />
            </View>
            {seats.length > 1 ? (
              <Pressable onPress={() => set({ seats: seats.filter((k) => k.id !== x.id) })} style={s.del} accessibilityRole="button" accessibilityLabel={`${x.name || '자리'} 빼기`} hitSlop={4}>
                <Ionicons name="trash-outline" size={18} color={C.mut} />
              </Pressable>
            ) : null}
          </View>
          <Step label="같은 시간에" unit="개" value={x.count} min={1} max={30} onChange={(n) => setSeat(x.id, { count: n })} />
          <Step label="하루 최대" unit="건" value={x.dayCap ?? 0} min={0} max={50} zero="제한 없음" onChange={(n) => setSeat(x.id, { dayCap: n || undefined })} />
        </Card>
      ))}
      {err ? <Note tone="err">{err}</Note> : null}
      {seats.length < MAX_SEATS ? (
        <Btn
          label="+ 자리 종류 추가"
          kind="line"
          onPress={() => set({ seats: [...seats, { id: `s${Date.now().toString(36)}`, name: '', count: 1 }] })}
        />
      ) : null}
      <Note>
        {seats.length > 1
          ? '자리가 여러 종류면 가격표에서 작업마다 어느 자리를 쓰는지 골라 주세요. 다른 자리끼리는 서로 막지 않아요.'
          : '예) 리프트 2개 + 얼라인먼트 1대처럼 장비가 따로 있으면 ‘자리 종류 추가’로 나눠 두세요.'}{' '}
        사장님이 직접 접수한 손님·현장 접수 손님도 자리를 차지해요.
      </Note>

      <H sub="작업이 끝나고 다음 손님까지 비워 둘 시간이에요. 정리·청소·이동 시간이에요.">작업 사이 여유</H>
      <Chips options={[0, 10, 15, 30, 60].map((n) => ({ value: String(n), label: n ? `${n}분` : '없음' }))} value={String(r.buffer ?? 0)} onChange={(v) => set({ buffer: Number(v) })} />

      <H>며칠 뒤까지 받을까요?</H>
      <Chips options={[7, 14, 30].map((n) => ({ value: String(n), label: `${n}일` }))} value={String(r.days)} onChange={(v) => set({ days: Number(v) })} />

      <H sub="매일 이 시간에는 예약을 안 받아요. 손님 화면 영업시간에도 보여요.">쉬는 시간</H>
      <Chips
        options={BREAKS.map((x) => ({ value: x, label: x || '없음' }))}
        value={r.breakFrom ? `${r.breakFrom}~${r.breakTo}` : ''}
        onChange={(v) => set(v ? { breakFrom: v.slice(0, 5), breakTo: v.slice(6) } : { breakFrom: '', breakTo: '' })}
      />

      <H sub="알림톡으로 가요. 노쇼가 크게 줄어요.">손님에게 예약 알림</H>
      <Toggle on={r.remindDayBefore} title="전날 저녁 7시" onPress={() => set({ remindDayBefore: !r.remindDayBefore })} />
      <Toggle on={r.remindHourBefore} title="1시간 전" onPress={() => set({ remindHourBefore: !r.remindHourBefore })} />

      <H>노쇼 막기</H>
      <Toggle
        on={r.noshowGuard}
        title={`노쇼 ${NOSHOW_LIMIT}번 이상인 손님은 앱 예약 막기`}
        body="이 손님은 가게에 전화해야만 예약할 수 있어요."
        onPress={() => set({ noshowGuard: !r.noshowGuard })}
      />

      <H>견적</H>
      <Toggle
        on={quote}
        title="앱으로 견적 요청 받기"
        body="손님이 사진과 내용을 보내면 견적서로 답해요. 손님이 수락하면 맡은 일이 돼요. 와서 봐야 값이 나오는 일에 맞아요."
        onPress={() => setQuote(!quote)}
      />

      <Btn label="시간 막기 · 막아 둔 시간 보기" kind="line" onPress={() => router.push('/booking-block')} />
      <Note>예약 가능한 시간은 ‘가게 꾸미기 › 영업시간’을 따라가요. 작업 시간이 긴 메뉴는 마감 전에 끝날 수 있는 시간에만 예약돼요. 며칠 맡겨 두는 작업은 맡기는 시간만 잡아요.</Note>
    </Screen>
  );
}

const BREAKS = ['', '12:00~13:00', '12:30~13:30', '13:00~14:00'];

function Step({ label, unit, value, min, max, zero, onChange }: { label: string; unit: string; value: number; min: number; max: number; zero?: string; onChange: (n: number) => void }) {
  const btn = (d: -1 | 1) => {
    const n = Math.min(max, Math.max(min, value + d));
    const off = n === value;
    return (
      <Pressable onPress={() => !off && onChange(n)} disabled={off} style={[s.stepB, off && { opacity: 0.35 }]} accessibilityRole="button" accessibilityLabel={`${label} ${d > 0 ? '하나 더' : '하나 덜'}`} hitSlop={4}>
        <Ionicons name={d > 0 ? 'add' : 'remove'} size={20} color={C.ink} />
      </Pressable>
    );
  };
  return (
    <View style={s.step}>
      <Text style={s.stepL}>{label}</Text>
      {btn(-1)}
      <Text style={s.stepV} accessibilityLiveRegion="polite">{value === 0 && zero ? zero : `${value}${unit}`}</Text>
      {btn(1)}
    </View>
  );
}

function Toggle({ on, title, body, onPress }: { on: boolean; title: string; body?: string; onPress: () => void }) {
  return (
    <Pressable onPress={onPress} accessibilityRole="switch" accessibilityState={{ checked: on }} style={s.tg}>
      <View style={{ flex: 1, gap: 2 }}>
        <Text style={s.t}>{title}</Text>
        {body ? <Text style={s.b}>{body}</Text> : null}
      </View>
      <Ionicons name={on ? 'checkbox' : 'square-outline'} size={26} color={on ? C.accText : '#c9cbd1'} />
    </Pressable>
  );
}

const s = StyleSheet.create({
  seatTop: { flexDirection: 'row', alignItems: 'flex-end', gap: 8 },
  del: { width: 44, height: 48, borderRadius: 12, backgroundColor: C.soft, alignItems: 'center', justifyContent: 'center' },
  step: { flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 44 },
  stepL: { flex: 1, fontSize: 15, color: C.ink, fontWeight: '600' },
  stepB: { width: 40, height: 40, borderRadius: 12, borderWidth: 1, borderColor: C.line, alignItems: 'center', justifyContent: 'center', backgroundColor: '#fff' },
  stepV: { minWidth: 76, textAlign: 'center', fontSize: 16, fontWeight: '800', color: C.ink },
  autoT: { fontSize: 16, fontWeight: '800', color: C.ink },
  autoB: { fontSize: 14, color: C.ink, lineHeight: 20 },
  tg: { flexDirection: 'row', alignItems: 'center', gap: 12, borderWidth: 1, borderColor: C.line, borderRadius: 14, padding: 14 },
  on: { borderColor: C.accText, backgroundColor: C.accSoft },
  row: { flexDirection: 'row', gap: 12, alignItems: 'center' },
  radio: { width: 22, height: 22, borderRadius: 11, borderWidth: 2, borderColor: '#c9cbd1', alignItems: 'center', justifyContent: 'center' },
  radioOn: { borderColor: C.accText },
  dot: { width: 10, height: 10, borderRadius: 5, backgroundColor: C.accText },
  t: { fontSize: 16, fontWeight: '700', color: C.ink },
  b: { fontSize: 13, color: C.mut, lineHeight: 19 },
});
