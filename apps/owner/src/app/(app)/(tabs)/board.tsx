import Ionicons from '@expo/vector-icons/Ionicons';
import {
  colors as C, industryOf, maskKrPhone, pendingExtra, Pill, Screen, totalOf, useBiz, useWide, won, type Job,
} from '@matgim/core';
import { Redirect, router } from 'expo-router';
import { useState } from 'react';
import { Image, Pressable, ScrollView, StyleSheet, Text, TextInput, useWindowDimensions, View } from 'react-native';

import type { Hov } from '@/features/desk/bars';
import { stageText, stageTone } from '@/features/job-card';

const ago = (iso: string) => {
  const m = Math.max(0, Math.round((Date.now() - new Date(iso).getTime()) / 60000));
  if (m < 60) return `${m}분 전`;
  if (m < 60 * 24) return `${Math.floor(m / 60)}시간 전`;
  return `${Math.floor(m / 1440)}일 전`;
};
const md = (iso: string) => {
  const d = new Date(iso);
  return `${d.getMonth() + 1}/${d.getDate()}`;
};
const open = (j: Job) => router.push({ pathname: '/job/[id]', params: { id: j.id } });

/** PC 맡은 일: 단계별 보드 + 끝난 일 표. 폰에선 첫 화면이 같은 역할이라 그리로 보낸다. */
/** 끝난 때: 맡김 결제 시각, 맡김 밖에서 닫았으면 그 시각 */
const doneAt = (j: Job) => j.payment?.paidAt ?? j.offlineAt ?? j.updatedAt;

export default function Board() {
  const wide = useWide();
  const { width } = useWindowDimensions();
  const { shop, jobs, refresh } = useBiz();
  const [view, setView] = useState<'board' | 'done'>('board');
  const [q, setQ] = useState('');
  if (!wide) return <Redirect href="/" />;
  // 사이드바 244 + 좌우 여백 64 + 칸 사이 14×4 + 스크롤바 여유 16. 좁으면 196px 고정 후 가로 스크롤
  const colW = Math.max(196, Math.floor((Math.min(width - 244, 1400) - 64 - 56 - 16) / 5));
  if (!shop) return null;
  const st = industryOf(shop.industry).stages;
  const key = q.trim().replace(/-/g, '');
  const hit = (j: Job) => !key || `${j.item} ${j.service} ${j.customerPhone.replace(/-/g, '')}`.includes(key);
  const list = jobs.filter(hit);
  const today = new Date().toDateString();
  const cols: { title: string; jobs: Job[]; hint: string }[] = [
    { title: '접수 · 사진 전', jobs: list.filter((j) => j.stage === 0), hint: `${st[1]} 사진을 보내요` },
    { title: st[1], jobs: list.filter((j) => j.stage === 1), hint: '작업을 시작하면 옮겨요' },
    { title: st[2], jobs: list.filter((j) => j.stage === 2), hint: '추가 작업은 손님 동의를 받아요' },
    { title: '결제 대기', jobs: list.filter((j) => j.stage === 3), hint: '완료 알림을 보냈어요' },
    { title: '오늘 끝남', jobs: list.filter((j) => j.stage === 4 && doneAt(j) && new Date(doneAt(j)).toDateString() === today), hint: '결제·인도까지 끝' },
  ];
  const done = list.filter((j) => j.stage === 4).sort((a, b) => doneAt(b).localeCompare(doneAt(a)));

  return (
    <Screen onRefresh={refresh} tabs wide>
      <View style={s.top}>
        <Text style={s.h} accessibilityRole="header">
          맡은 일
        </Text>
        <View style={s.seg} accessibilityRole="tablist">
          {(['board', 'done'] as const).map((v) => (
            <Pressable key={v} onPress={() => setView(v)} style={[s.segB, view === v && s.segOn]} accessibilityRole="tab" accessibilityState={{ selected: view === v }}>
              <Text style={[s.segT, view === v && s.segTOn]}>{v === 'board' ? `진행 보드 ${jobs.filter((j) => j.stage < 4).length}` : `끝난 일 ${jobs.filter((j) => j.stage === 4).length}`}</Text>
            </Pressable>
          ))}
        </View>
        <View style={{ flex: 1 }} />
        <View style={s.search}>
          <Ionicons name="search" size={16} color={C.mut} />
          <TextInput value={q} onChangeText={setQ} placeholder={`${industryOf(shop.industry).itemLabel} · 작업 · 전화 뒷자리`} placeholderTextColor="#9a9da5" style={s.searchIn} accessibilityLabel="맡은 일 찾기" />
        </View>
        <Pressable onPress={() => router.push('/walkin')} style={({ hovered, pressed }: Hov) => [s.add, (hovered || pressed) && { opacity: 0.88 }]} accessibilityRole="button">
          <Ionicons name="walk-outline" size={17} color="#fff" />
          <Text style={s.addT}>예약 없이 온 손님 접수</Text>
        </Pressable>
      </View>

      {view === 'board' ? (
        <ScrollView horizontal contentContainerStyle={s.cols} showsHorizontalScrollIndicator>
          {cols.map((c, i) => (
            <View key={c.title} style={[s.col, { width: colW }, i === 4 && s.colDone]}>
              <View style={s.colHead}>
                <Text style={s.colT}>{c.title}</Text>
                <Text style={s.colN}>{c.jobs.length}</Text>
              </View>
              <Text style={s.colHint}>{c.hint}</Text>
              {c.jobs.map((j) => (
                <Tile key={j.id} j={j} st={st} />
              ))}
              {!c.jobs.length ? <Text style={s.none}>{key ? '찾는 일이 없어요' : '비어 있어요'}</Text> : null}
            </View>
          ))}
        </ScrollView>
      ) : (
        <View style={s.table} accessibilityRole="list">
          <View style={[s.tr, s.th]}>
            {HEAD.map(([t, w]) => (
              <Text key={t} style={[s.thT, { flex: w }, NUM.has(t) && s.num]}>
                {t}
              </Text>
            ))}
          </View>
          {done.map((j) => {
            const p = j.payment;
            if (!p)
              return (
                <Pressable key={j.id} onPress={() => open(j)} style={({ hovered }: Hov) => [s.tr, hovered && { backgroundColor: C.soft }]} accessibilityRole="button" accessibilityLabel={`${j.item} ${j.service} 맡김 밖에서 결제`}>
                  <Text style={[s.td, { flex: 0.7 }]}>{md(doneAt(j))}</Text>
                  <Text style={[s.td, s.tdB, { flex: 1.8 }]} numberOfLines={1}>
                    {j.item || '–'}
                  </Text>
                  <Text style={[s.td, { flex: 1.6 }]} numberOfLines={1}>
                    {j.service}
                  </Text>
                  <Text style={[s.td, { flex: 1 }]} numberOfLines={1}>{maskKrPhone(j.customerPhone)}</Text>
                  <Text style={[s.td, s.num, s.mutT, { flex: 3.5 }]}>{won(totalOf(j))} · 맡김 밖에서 결제 (수수료·정산 없음)</Text>
                </Pressable>
              );
            return (
              <Pressable key={j.id} onPress={() => open(j)} style={({ hovered }: Hov) => [s.tr, hovered && { backgroundColor: C.soft }]} accessibilityRole="button" accessibilityLabel={`${j.item} ${j.service} ${won(p.total)}`}>
                <Text style={[s.td, { flex: 0.7 }]}>{md(p.paidAt)}</Text>
                <Text style={[s.td, s.tdB, { flex: 1.8 }]} numberOfLines={1}>
                  {j.item || '–'}
                </Text>
                <Text style={[s.td, { flex: 1.6 }]} numberOfLines={1}>
                  {j.service}
                  {j.extras.some((x) => x.status === 'approved') ? <Text style={s.plus}> +추가</Text> : null}
                </Text>
                <Text style={[s.td, { flex: 1 }]} numberOfLines={1}>{maskKrPhone(j.customerPhone)}</Text>
                <Text style={[s.td, s.num, s.tdB, { flex: 1 }]}>
                  {won(p.total)}
                  {p.refunded ? <Text style={s.plus}>{`\n환불 −${won(p.refunded)}`}</Text> : null}
                </Text>
                <Text style={[s.td, s.num, s.mutT, { flex: 0.8 }]}>−{won(p.fee)}</Text>
                <Text style={[s.td, s.num, s.tdB, { flex: 1 }]}>{won(p.payout)}</Text>
                <Text style={[s.td, s.num, { flex: 0.7 }]}>{md(p.payoutOn)}</Text>
              </Pressable>
            );
          })}
          {!done.length ? <Text style={s.none}>{key ? '찾는 일이 없어요' : '아직 끝난 일이 없어요'}</Text> : null}
        </View>
      )}
    </Screen>
  );
}

const HEAD: [string, number][] = [['결제일', 0.7], ['맡긴 것', 1.8], ['작업', 1.6], ['손님', 1], ['결제', 1], ['수수료', 0.8], ['받을 돈', 1], ['입금일', 0.7]];
const NUM = new Set(['결제', '수수료', '받을 돈', '입금일']);

function Tile({ j, st }: { j: Job; st: readonly string[] }) {
  const thumb = j.photos.find((p) => p.kind === 'before') ?? j.photos[0];
  const wait = pendingExtra(j);
  return (
    <Pressable onPress={() => open(j)} style={({ hovered }: Hov) => [s.tile, wait && s.tileWarn, hovered && s.tileHover]} accessibilityRole="button" accessibilityLabel={`${j.item} ${j.service} ${stageText(j, st)}`}>
      <View style={s.tileRow}>
        {thumb ? (
          <Image source={{ uri: thumb.uri }} style={s.thumb} accessibilityIgnoresInvertColors />
        ) : (
          <View style={[s.thumb, s.noThumb]}>
            <Ionicons name="camera-outline" size={18} color={C.mut} />
          </View>
        )}
        <View style={{ flex: 1, gap: 2, minWidth: 0 }}>
          <Text style={s.item} numberOfLines={1}>
            {j.item || j.service}
          </Text>
          <Text style={s.svc} numberOfLines={1}>
            {j.service}
          </Text>
          <Text style={s.meta} numberOfLines={1}>
            {maskKrPhone(j.customerPhone)}
          </Text>
        </View>
      </View>
      <View style={s.tileFoot}>
        <Text style={s.price} numberOfLines={1}>
          {won(totalOf(j))}
        </Text>
        <View style={{ flex: 1 }} />
        {wait ? <Pill text="동의 대기" tone={stageTone(j)} /> : <Text style={s.meta} numberOfLines={1}>
            {ago(j.updatedAt)}
          </Text>}
      </View>
      {wait ? (
        <Text style={s.wait} numberOfLines={1}>
          {wait.title} {won(wait.amount)} 답 기다리는 중
        </Text>
      ) : null}
    </Pressable>
  );
}

const s = StyleSheet.create({
  top: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingTop: 8, flexWrap: 'wrap' },
  h: { fontSize: 26, fontWeight: '800', color: C.ink, letterSpacing: -0.5, marginRight: 6 },
  seg: { flexDirection: 'row', backgroundColor: C.soft, borderRadius: 12, padding: 3 },
  segB: { paddingHorizontal: 14, paddingVertical: 8, borderRadius: 9 },
  segOn: { backgroundColor: '#fff', shadowColor: '#000', shadowOpacity: 0.06, shadowRadius: 4, shadowOffset: { width: 0, height: 1 } },
  segT: { fontSize: 14, fontWeight: '600', color: C.mut },
  segTOn: { color: C.ink, fontWeight: '800' },
  search: { flexDirection: 'row', alignItems: 'center', gap: 8, borderWidth: 1, borderColor: C.line, borderRadius: 12, paddingHorizontal: 12, height: 40, width: 280 },
  searchIn: { flex: 1, fontSize: 14, color: C.ink, outlineStyle: 'none' } as object,
  add: { flexDirection: 'row', alignItems: 'center', gap: 6, backgroundColor: C.acc, borderRadius: 12, paddingHorizontal: 14, height: 40 },
  addT: { color: '#fff', fontSize: 14, fontWeight: '800' },

  cols: { gap: 14, paddingBottom: 8, alignItems: 'flex-start' },
  col: { backgroundColor: C.soft, borderRadius: 16, padding: 12, gap: 8 },
  colDone: { backgroundColor: '#f1f7f2' },
  colHead: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 4 },
  colT: { fontSize: 15, fontWeight: '800', color: C.ink },
  colN: { fontSize: 13, fontWeight: '800', color: C.mut, backgroundColor: '#fff', borderRadius: 999, paddingHorizontal: 8, paddingVertical: 1, overflow: 'hidden' },
  colHint: { fontSize: 12, color: C.mut, paddingHorizontal: 4, marginBottom: 2 },
  none: { fontSize: 13, color: '#9a9da5', textAlign: 'center', paddingVertical: 20 },

  tile: { backgroundColor: '#fff', borderRadius: 12, padding: 10, gap: 8, borderWidth: 1, borderColor: C.line },
  tileWarn: { borderColor: '#f5c98a' },
  tileHover: { borderColor: '#c9cbd1', shadowColor: '#000', shadowOpacity: 0.06, shadowRadius: 8, shadowOffset: { width: 0, height: 2 } },
  tileRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  thumb: { width: 52, height: 40, borderRadius: 8, backgroundColor: '#e9e9ee' },
  noThumb: { alignItems: 'center', justifyContent: 'center' },
  item: { fontSize: 14, fontWeight: '800', color: C.ink },
  svc: { fontSize: 12, color: C.mut },
  tileFoot: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  price: { fontSize: 14, fontWeight: '800', color: C.ink, flexShrink: 0 },
  meta: { fontSize: 11, color: '#9a9da5', flexShrink: 1 },
  wait: { fontSize: 12, color: '#8a4a00' },

  table: { borderWidth: 1, borderColor: C.line, borderRadius: 16, overflow: 'hidden' },
  tr: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 16, paddingVertical: 12, borderBottomWidth: 1, borderBottomColor: C.line },
  th: { backgroundColor: C.soft, paddingVertical: 10 },
  thT: { fontSize: 12, fontWeight: '700', color: C.mut },
  td: { fontSize: 14, color: C.ink },
  tdB: { fontWeight: '700' },
  num: { textAlign: 'right', fontVariant: ['tabular-nums'] },
  mutT: { color: C.mut },
  plus: { fontSize: 12, color: C.accText, fontWeight: '700' },
});
