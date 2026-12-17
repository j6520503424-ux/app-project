import Ionicons from '@expo/vector-icons/Ionicons';
import { colors as C, commas, INVITE_RULES, POINT_RULES, REVIEW_POINTS, Screen, useMarket } from '@matgim/core';
import { router } from 'expo-router';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { Empty } from '@/features/parts';

const day = (iso: string) => {
  const d = new Date(iso);
  return `${d.getMonth() + 1}.${d.getDate()}`;
};
const md = (iso: string) => new Date(iso).toLocaleDateString('ko-KR', { month: 'long', day: 'numeric' });
const left = (iso: string) => Math.max(0, Math.ceil((new Date(iso).getTime() - Date.now()) / 86400000));

/** 포인트: 쓸 수 있는 포인트 · 들어올 포인트 · 곧 사라질 포인트 · 규칙 · 내역 */
export default function Points() {
  const { points, pointInfo, pointLog } = useMarket();
  const soon = pointInfo.pending.reduce((a, x) => a + x.amount, 0);
  const now = new Date().toISOString();
  const log = [...pointLog, ...pointInfo.expired].sort((a, b) => b.at.localeCompare(a.at));
  return (
    <Screen onBack={() => router.back()} title="포인트">
      <View style={s.card}>
        <Text style={s.k}>지금 쓸 수 있는 포인트</Text>
        <Text style={s.v}>{commas(points)}P</Text>
        {soon ? <Text style={s.sub}>들어올 포인트 {commas(soon)}P</Text> : null}
      </View>

      {pointInfo.expiring.length ? (
        <View style={s.warn}>
          <Ionicons name="time-outline" size={18} color="#b4541a" />
          <View style={{ flex: 1, gap: 2 }}>
            {pointInfo.expiring.map((x, i) => (
              <Text key={x.expiresAt + i} style={s.warnT}>
                {commas(x.amount)}P가 {md(x.expiresAt)}에 사라져요 ({left(x.expiresAt)}일 남음)
              </Text>
            ))}
            <Text style={s.warnS}>다음 결제 때 먼저 쓰이도록 해 뒀어요.</Text>
          </View>
        </View>
      ) : null}

      {pointInfo.pending.length ? (
        <>
          <Text style={s.sec}>들어올 포인트</Text>
          <View style={s.box}>
            {pointInfo.pending.map((p, i) => (
              <View key={p.availableAt + i} style={[s.row, i > 0 && s.rowLine]}>
                <Text style={s.d}>{day(p.availableAt)}</Text>
                <Text style={s.t} numberOfLines={2}>
                  {p.text}
                </Text>
                <Text style={[s.a, { color: C.mut }]}>+{commas(p.amount)}P</Text>
              </View>
            ))}
          </View>
        </>
      ) : null}

      <View style={s.rules}>
        <Text style={s.ruleH}>포인트 규칙</Text>
        <Rule text="결제할 때 1P = 1원으로 써요." />
        <Rule text={`한 번에 결제 금액의 절반, ${commas(POINT_RULES.maxPerPay)}P까지 쓸 수 있어요.`} />
        <Rule text={`후기를 쓰면 ${commas(REVIEW_POINTS)}P (같은 가게는 한 달에 한 번). 결제 ${POINT_RULES.vestDays}일 뒤에 들어와요.`} />
        <Rule text={`친구를 초대해 친구가 첫 결제를 하면 둘 다 ${commas(INVITE_RULES.reward)}P.`} />
        <Rule text="들어온 날부터 1년이 지나면 사라져요. 쓸 때는 먼저 사라질 포인트부터 써요." />
      </View>

      <Pressable onPress={() => router.push('/invite')} style={s.inv} accessibilityRole="button">
        <Ionicons name="people-outline" size={20} color={C.accText} />
        <Text style={s.invT}>친구 초대하고 {commas(INVITE_RULES.reward)}P 받기</Text>
        <Ionicons name="chevron-forward" size={18} color="#b4b6bc" />
      </Pressable>

      <Text style={s.sec}>내역</Text>
      {log.length === 0 ? (
        <Empty icon="gift-outline" title="아직 내역이 없어요" />
      ) : (
        <View>
          {log.map((p, i) => {
            const wait = p.amount > 0 && (p.availableAt ?? p.at) > now;
            return (
              <View key={p.at + i} style={[s.row, i > 0 && s.rowLine]}>
                <Text style={s.d}>{day(p.at)}</Text>
                <View style={{ flex: 1, gap: 2 }}>
                  <Text style={s.t} numberOfLines={2}>
                    {p.text}
                  </Text>
                  {wait ? <Text style={s.tag}>{md(p.availableAt ?? p.at)}에 들어와요</Text> : null}
                </View>
                <Text style={[s.a, (p.amount < 0 || wait) && { color: C.mut }]}>
                  {p.amount > 0 ? '+' : ''}
                  {commas(p.amount)}P
                </Text>
              </View>
            );
          })}
        </View>
      )}
    </Screen>
  );
}

function Rule({ text }: { text: string }) {
  return (
    <View style={s.rule}>
      <Text style={s.dot}>·</Text>
      <Text style={s.ruleT}>{text}</Text>
    </View>
  );
}

const s = StyleSheet.create({
  card: { backgroundColor: C.ink, borderRadius: 18, padding: 18, gap: 4 },
  k: { fontSize: 14, color: '#c9cbd0', fontWeight: '600' },
  v: { fontSize: 32, color: '#fff', fontWeight: '800', letterSpacing: -0.5 },
  sub: { fontSize: 14, color: '#c9cbd0', fontWeight: '600', marginTop: 2 },
  warn: { flexDirection: 'row', gap: 10, backgroundColor: '#fff4e8', borderRadius: 14, padding: 14, alignItems: 'flex-start' },
  warnT: { fontSize: 14, fontWeight: '700', color: '#8a3d0f' },
  warnS: { fontSize: 13, color: '#8a5a3a' },
  sec: { fontSize: 16, fontWeight: '800', color: C.ink },
  box: { borderWidth: 1, borderColor: C.line, borderRadius: 14, paddingHorizontal: 14 },
  rules: { backgroundColor: C.soft, borderRadius: 14, padding: 14, gap: 4 },
  inv: { flexDirection: 'row', alignItems: 'center', gap: 10, borderWidth: 1, borderColor: C.line, borderRadius: 14, padding: 14 },
  invT: { flex: 1, fontSize: 15, fontWeight: '700', color: C.ink },
  ruleH: { fontSize: 14, fontWeight: '800', color: C.ink, marginBottom: 2 },
  rule: { flexDirection: 'row', gap: 6 },
  dot: { fontSize: 13, color: C.mut, lineHeight: 19 },
  ruleT: { flex: 1, fontSize: 13, color: C.mut, lineHeight: 19 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 14 },
  rowLine: { borderTopWidth: 1, borderTopColor: C.line },
  d: { width: 40, fontSize: 13, color: C.mut },
  t: { fontSize: 15, color: C.ink },
  tag: { fontSize: 12, color: C.accText, fontWeight: '700' },
  a: { fontSize: 15, fontWeight: '800', color: C.accText },
});
