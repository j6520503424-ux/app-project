import Ionicons from '@expo/vector-icons/Ionicons';
import { Card, colors as C, dateLabel, Field, industryOf, maskKrPhone, Note, Pill, Screen, useBiz, won } from '@matgim/core';
import { router } from 'expo-router';
import { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import { custTags, customersOf, type Customer } from '@/features/customers';

type Sort = 'recent' | 'visits' | 'spent';
const SORTS: { v: Sort; label: string; cmp: (a: Customer, b: Customer) => number }[] = [
  { v: 'recent', label: '최근 온 순', cmp: (a, b) => (b.last || b.next?.date || '').localeCompare(a.last || a.next?.date || '') },
  { v: 'visits', label: '자주 온 순', cmp: (a, b) => b.visits - a.visits || b.spent - a.spent },
  { v: 'spent', label: '많이 맡긴 순', cmp: (a, b) => b.spent - a.spent || b.visits - a.visits },
];
const ago = (iso: string) => {
  if (!iso) return '';
  const d = Math.floor((Date.now() - new Date(iso).getTime()) / 86400000);
  return d <= 0 ? '오늘' : d < 30 ? `${d}일 전` : `${Math.floor(d / 30)}달 전`;
};

/** 손님 장부: 우리 가게에 온 손님을 번호별로. 메모·노쇼·단골을 한눈에. */
export default function Customers() {
  const { shop, bookings, jobs, reviews, notes, refresh } = useBiz();
  const [q, setQ] = useState('');
  const [sort, setSort] = useState<Sort>('recent');
  if (!shop) return null;
  const ind = industryOf(shop.industry);
  const all = customersOf(bookings, jobs, reviews, notes);
  const back = all.filter((c) => c.visits >= 2).length;
  const came = all.filter((c) => c.visits >= 1).length;
  const needle = q.replace(/\s|-/g, '');
  const list = all
    .filter((c) => !needle || c.phone.replace(/-/g, '').endsWith(needle) || (c.item + c.memo).replace(/\s/g, '').includes(needle))
    .sort(SORTS.find((x) => x.v === sort)!.cmp);

  return (
    <Screen onRefresh={refresh} title="손님 장부" onBack={() => router.back()}>
      <Card tone="soft">
        <View style={s.stats}>
          <Stat n={String(all.length)} label="손님" />
          <Stat n={String(back)} label="다시 온 손님" />
          <Stat n={came ? `${Math.round((back / came) * 100)}%` : '-'} label="재방문율" />
        </View>
      </Card>
      <Field label="찾기" hideLabel value={q} onChangeText={setQ} placeholder={`전화 뒷자리 · ${ind.itemLabel} · 메모`} />
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={s.chips}>
        {SORTS.map((x) => {
          const on = sort === x.v;
          return (
            <Pressable key={x.v} onPress={() => setSort(x.v)} style={[s.chip, on && s.chipOn]} accessibilityRole="button" accessibilityState={{ selected: on }}>
              <Text style={[s.chipT, on && s.chipTOn]}>{x.label}</Text>
            </Pressable>
          );
        })}
      </ScrollView>

      {list.length ? (
        <View style={s.list}>
          {list.map((c, i) => (
            <Pressable
              key={c.phone}
              onPress={() => router.push({ pathname: '/customer/[phone]', params: { phone: c.phone } })}
              style={({ pressed }) => [s.row, i > 0 && s.rowLine, pressed && { backgroundColor: C.soft }]}
              accessibilityRole="button"
              accessibilityLabel={`${maskKrPhone(c.phone)} 손님 ${c.visits}번 방문`}>
              <View style={s.av}>
                <Text style={s.avT}>{c.item.split(' · ')[0].slice(0, 1) || '손'}</Text>
              </View>
              <View style={{ flex: 1, gap: 3 }}>
                <View style={s.line}>
                  <Text style={s.phone}>{maskKrPhone(c.phone)}</Text>
                  {custTags(c).map((t) => (
                    <Pill key={t.text} text={t.text} tone={t.tone} />
                  ))}
                </View>
                <Text style={s.meta} numberOfLines={1}>
                  {[c.item.split(' · ')[0], c.visits ? `${c.visits}번 · ${won(c.spent)}` : '', c.next ? `다음 ${dateLabel(c.next.date, true)} ${c.next.time}` : c.last ? ago(c.last) : '']
                    .filter(Boolean)
                    .join(' · ')}
                </Text>
                {c.memo ? (
                  <Text style={s.memo} numberOfLines={1}>
                    <Ionicons name="create-outline" size={12} color={C.accText} /> {c.memo}
                  </Text>
                ) : null}
              </View>
              <Ionicons name="chevron-forward" size={18} color={C.mut} />
            </Pressable>
          ))}
        </View>
      ) : (
        <Text style={s.empty}>{q ? '찾는 손님이 없어요.' : '아직 손님이 없어요. 예약이 들어오면 여기에 쌓여요.'}</Text>
      )}
      <Note>전화번호는 가려서 보여요. 메모는 사장님만 보고 손님에게는 안 보여요.</Note>
    </Screen>
  );
}

function Stat({ n, label }: { n: string; label: string }) {
  return (
    <View style={{ flex: 1, alignItems: 'center', gap: 2 }}>
      <Text style={s.statN}>{n}</Text>
      <Text style={s.statL}>{label}</Text>
    </View>
  );
}

const s = StyleSheet.create({
  stats: { flexDirection: 'row' },
  statN: { fontSize: 20, fontWeight: '800', color: C.ink },
  statL: { fontSize: 12, color: C.mut },
  chips: { gap: 8 },
  chip: { paddingHorizontal: 14, paddingVertical: 8, borderRadius: 18, backgroundColor: C.soft },
  chipOn: { backgroundColor: C.ink },
  chipT: { fontSize: 13, fontWeight: '600', color: C.ink },
  chipTOn: { color: '#fff' },
  list: { borderRadius: 16, borderWidth: 1, borderColor: C.line, overflow: 'hidden', backgroundColor: '#fff' },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 14, paddingVertical: 12 },
  rowLine: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: C.line },
  av: { width: 40, height: 40, borderRadius: 20, backgroundColor: C.accSoft, alignItems: 'center', justifyContent: 'center' },
  avT: { fontSize: 16, fontWeight: '800', color: C.accText },
  line: { flexDirection: 'row', alignItems: 'center', gap: 6, flexWrap: 'wrap' },
  phone: { fontSize: 15, fontWeight: '800', color: C.ink },
  meta: { fontSize: 13, color: C.mut },
  memo: { fontSize: 13, color: C.accText },
  empty: { fontSize: 15, color: C.mut, textAlign: 'center', paddingVertical: 24 },
});
