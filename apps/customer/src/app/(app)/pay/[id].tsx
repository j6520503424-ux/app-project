import Ionicons from '@expo/vector-icons/Ionicons';
import { Btn, colors as C, commas, maxPointsFor, parseWon, POINT_RULES, Screen, totalOf, useMarket, won } from '@matgim/core';
import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Image, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';

import { notify, run, toast } from '@/features/notify';
import { Empty } from '@/features/parts';

const METHODS = [
  { id: 'card', label: '카드', icon: 'card-outline' },
  { id: 'bank', label: '계좌이체', icon: 'business-outline' },
  { id: 'phone', label: '휴대폰 결제', icon: 'phone-portrait-outline' },
] as const;

/** 결제: 맡긴 금액 + 동의한 추가 작업 = 합계, 쓸 포인트(직접 입력·전액), 결제 수단 */
export default function Pay() {
  // ok·msg: 결제창(웹)에서 돌아왔을 때 결과
  const { id, ok, msg } = useLocalSearchParams<{ id: string; ok?: string; msg?: string }>();
  const { jobs, shopOf, points, pointInfo, pay } = useMarket();
  // 쓸 포인트. null이면 아직 안 건드림 → 쓸 수 있는 만큼 모두
  const [ptIn, setPtIn] = useState<number | null>(null);
  const [method, setMethod] = useState<string>('card');
  const [busy, setBusy] = useState(false);
  const j = jobs.find((x) => x.id === id);
  const m = shopOf(j?.shopId);
  if (!j || !m || j.stage !== 3)
    return (
      <Screen onBack={() => router.back()} title="결제">
        <Empty
          icon="checkmark-circle-outline"
          title={j?.payment ? (ok === '1' ? '결제했어요' : '이미 결제했어요') : ok === '1' ? '결제를 확인하는 중이에요' : '아직 결제할 때가 아니에요'}
          sub={j?.payment || ok === '1' ? '맡긴 일 화면에서 영수증을 볼 수 있어요.' : '작업이 끝나면 사장님이 결제를 요청해요.'}
        />
      </Screen>
    );
  const total = totalOf(j);
  const extras = j.extras.filter((e) => e.status === 'approved');
  // 한 번에 결제 금액의 절반 · 5,000P까지
  const maxPts = maxPointsFor(total, points);
  const why = maxPts >= points ? '' : Math.floor(total * POINT_RULES.maxRate) <= POINT_RULES.maxPerPay ? '결제 금액의 절반까지' : `한 번에 ${commas(POINT_RULES.maxPerPay)}P까지`;
  const soon = pointInfo.pending.reduce((a, x) => a + x.amount, 0);
  const used = Math.min(ptIn ?? maxPts, maxPts);
  const over = ptIn !== null && ptIn > maxPts;
  const due = total - used;
  const label = METHODS.find((x) => x.id === method)?.label ?? '카드';
  const after = j.photos.filter((p) => p.kind === 'after');
  const later = () => {
    notify('가게에서 보고 결제하세요', `찾으러 가서 확인한 뒤 맡긴 일 화면에서 결제하면 돼요.`);
    router.back();
  };
  const go = () =>
    run(async () => {
      setBusy(true);
      try {
        await pay(j.id, { points: used, method: label });
        toast('결제했어요', `${m.shop.name} · ${won(due)}${used ? ` (포인트 ${commas(used)}P 사용)` : ''}`);
        router.replace({ pathname: '/job/[id]', params: { id: j.id } });
      } finally {
        setBusy(false);
      }
    });

  return (
    <Screen
      onBack={() => router.back()}
      title="결제"
      footer={
        <>
          <Btn label={`${won(due)} 결제하기`} onPress={go} busy={busy} />
          <Btn label="찾으러 가서 보고 결제할게요" kind="ghost" onPress={later} disabled={busy} />
        </>
      }>
      {ok === '0' && msg ? (
        <View style={s.fail}>
          <Ionicons name="alert-circle-outline" size={18} color={C.danger} />
          <Text style={s.failT}>{msg}</Text>
        </View>
      ) : null}
      <View>
        <Text style={s.shop}>{m.shop.name}</Text>
        <Text style={s.h} accessibilityRole="header">
          {j.item} · {j.service}
        </Text>
      </View>

      {after.length ? (
        <View style={{ gap: 8 }}>
          <Text style={s.sec}>완료 사진 · 결제 전에 확인해 주세요</Text>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
            {after.map((p, i) => (
              <Image key={p.id} source={{ uri: p.uri }} style={s.after} accessibilityLabel={`완료 사진 ${i + 1}`} />
            ))}
          </ScrollView>
        </View>
      ) : null}

      <View style={s.box}>
        <Row k={j.service} v={won(j.basePrice)} />
        {extras.map((x) => (
          <Row key={x.id} k={`추가 · ${x.title}`} v={`+${won(x.amount)}`} />
        ))}
        <View style={s.line} />
        <Row k="합계" v={won(total)} strong />
      </View>

      <View style={s.box}>
        <View style={s.ptRow}>
          <View style={{ flex: 1 }}>
            <Text style={s.ptK}>포인트 쓰기</Text>
            <Text style={s.ptS}>
              가진 포인트 {commas(points)}P{points > 0 && maxPts < points ? ` · 이번엔 ${commas(maxPts)}P까지 (${why})` : ''}
            </Text>
          </View>
        </View>
        <View style={s.ptIn}>
          <View style={[s.ptBox, over && { borderColor: '#e5484d' }, points <= 0 && { opacity: 0.5 }]}>
            <TextInput
              value={used || ptIn !== null ? commas(ptIn ?? used) : ''}
              onChangeText={(v) => setPtIn(v.replace(/[^0-9]/g, '') ? parseWon(v) : 0)}
              onBlur={() => setPtIn(used)}
              keyboardType="number-pad"
              placeholder="0"
              placeholderTextColor="#b4b6bc"
              editable={points > 0}
              style={s.ptInput}
              accessibilityLabel="쓸 포인트"
            />
            <Text style={s.ptUnit}>P</Text>
          </View>
          <Pressable
            onPress={() => setPtIn(used === maxPts ? 0 : maxPts)}
            disabled={points <= 0}
            style={[s.ptAll, used === maxPts && maxPts > 0 && s.ptAllOn, points <= 0 && { opacity: 0.5 }]}
            accessibilityRole="button"
            accessibilityLabel={used === maxPts && maxPts > 0 ? '포인트 안 쓰기' : '포인트 모두 쓰기'}>
            <Text style={[s.ptAllT, used === maxPts && maxPts > 0 && { color: '#fff' }]}>{used === maxPts && maxPts > 0 ? '안 쓰기' : '모두 쓰기'}</Text>
          </Pressable>
        </View>
        {over ? <Text style={s.ptErr}>최대 {commas(maxPts)}P까지 쓸 수 있어요. {commas(maxPts)}P로 계산했어요.</Text> : null}
        {points <= 0 ? <Text style={s.ptS}>후기를 쓰면 포인트가 쌓여요.</Text> : null}
        {soon ? <Text style={s.ptS}>들어올 포인트 {commas(soon)}P는 결제 {POINT_RULES.vestDays}일 뒤부터 쓸 수 있어요.</Text> : null}
        <Text style={s.ptRule}>1P = 1원 · 한 번에 결제 금액의 절반, {commas(POINT_RULES.maxPerPay)}P까지</Text>
        {used ? <Row k="포인트 할인" v={`-${won(used)}`} /> : null}
      </View>

      <View style={{ gap: 8 }}>
        <Text style={s.sec}>결제 수단</Text>
        {METHODS.map((x) => {
          const on = method === x.id;
          return (
            <Pressable key={x.id} onPress={() => setMethod(x.id)} style={[s.opt, on && s.optOn]} accessibilityRole="radio" accessibilityState={{ checked: on }}>
              <Ionicons name={x.icon} size={20} color={on ? C.accText : C.mut} />
              <Text style={[s.optT, on && { color: C.ink, fontWeight: '700' }]}>{x.label}</Text>
              <View style={[s.radio, on && s.radioOn]}>{on ? <View style={s.dot} /> : null}</View>
            </Pressable>
          );
        })}
      </View>

      <View style={s.due}>
        <Text style={s.dueK}>낼 금액</Text>
        <Text style={s.dueV}>{won(due)}</Text>
      </View>
      <View style={s.info}>
        <Ionicons name="lock-closed-outline" size={15} color={C.mut} />
        <Text style={s.infoT}>결제하면 바로 사장님께 알려요. 받는 금액은 동의한 금액과 같아요. (시연이라 실제로 돈이 나가지 않아요)</Text>
      </View>
      <View style={s.info}>
        <Ionicons name="return-down-back-outline" size={15} color={C.mut} />
        <Text style={s.infoT}>이미 끝난 작업이라 단순히 마음이 바뀌었다는 이유로는 환불이 어려워요. 작업이 약속과 다르면 3개월 안에 맡긴 일 화면에서 환불을 요청할 수 있어요.</Text>
      </View>
    </Screen>
  );
}

function Row({ k, v, strong }: { k: string; v: string; strong?: boolean }) {
  return (
    <View style={s.row}>
      <Text style={[s.rk, strong && s.strongK]} numberOfLines={1}>
        {k}
      </Text>
      <Text style={[s.rv, strong && s.strongV]}>{v}</Text>
    </View>
  );
}

const s = StyleSheet.create({
  after: { width: 120, height: 120, borderRadius: 12, backgroundColor: C.soft },
  fail: { flexDirection: 'row', gap: 8, alignItems: 'center', backgroundColor: '#fdf0f4', borderRadius: 12, padding: 12 },
  failT: { flex: 1, fontSize: 14, color: C.ink, fontWeight: '600' },
  shop: { fontSize: 14, color: C.mut, fontWeight: '600' },
  h: { fontSize: 22, fontWeight: '800', color: C.ink, letterSpacing: -0.4, marginTop: 2 },
  box: { borderWidth: 1, borderColor: C.line, borderRadius: 16, padding: 14, gap: 8 },
  row: { flexDirection: 'row', justifyContent: 'space-between', gap: 12 },
  rk: { flex: 1, fontSize: 15, color: C.mut },
  rv: { fontSize: 15, color: C.ink, fontWeight: '600' },
  strongK: { color: C.ink, fontWeight: '800', fontSize: 16 },
  strongV: { fontWeight: '800', fontSize: 17 },
  line: { height: 1, backgroundColor: C.line },
  ptRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  ptK: { fontSize: 15, fontWeight: '700', color: C.ink },
  ptS: { fontSize: 13, color: C.mut, marginTop: 2 },
  ptIn: { flexDirection: 'row', gap: 8, alignItems: 'center' },
  ptBox: { flex: 1, minWidth: 0, flexDirection: 'row', alignItems: 'center', borderWidth: 1.5, borderColor: C.line, borderRadius: 12, paddingHorizontal: 14, height: 48 },
  ptInput: { flex: 1, minWidth: 0, width: '100%', outlineStyle: 'none' as never, fontSize: 17, fontWeight: '700', color: C.ink, textAlign: 'right', paddingVertical: 0 },
  ptUnit: { fontSize: 16, fontWeight: '700', color: C.mut, marginLeft: 6 },
  ptAll: { height: 48, paddingHorizontal: 14, borderRadius: 12, borderWidth: 1.5, borderColor: C.acc, alignItems: 'center', justifyContent: 'center' },
  ptAllOn: { backgroundColor: C.acc },
  ptAllT: { fontSize: 14, fontWeight: '800', color: C.accText },
  ptErr: { fontSize: 13, color: '#e5484d' },
  ptRule: { fontSize: 12, color: C.mut },
  sec: { fontSize: 15, fontWeight: '800', color: C.ink },
  opt: { flexDirection: 'row', alignItems: 'center', gap: 10, borderWidth: 1, borderColor: C.line, borderRadius: 14, paddingHorizontal: 14, minHeight: 52 },
  optOn: { borderColor: C.acc, backgroundColor: C.accSoft },
  optT: { flex: 1, fontSize: 15, color: C.ink },
  radio: { width: 20, height: 20, borderRadius: 10, borderWidth: 2, borderColor: '#c9cbd0', alignItems: 'center', justifyContent: 'center' },
  radioOn: { borderColor: C.acc },
  dot: { width: 10, height: 10, borderRadius: 5, backgroundColor: C.acc },
  due: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline' },
  dueK: { fontSize: 16, fontWeight: '700', color: C.ink },
  dueV: { fontSize: 26, fontWeight: '800', color: C.accText },
  info: { flexDirection: 'row', gap: 6 },
  infoT: { flex: 1, fontSize: 13, color: C.mut, lineHeight: 19 },
});
