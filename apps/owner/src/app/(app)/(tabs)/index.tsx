import { Btn, Card, Chips, colors as C, DemoBadge, H, pendingExtra, Pill, Screen, useAuth, useBiz, won } from '@matgim/core';
import { router } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { JobCard } from '@/features/job-card';

const isToday = (iso?: string) => !!iso && new Date(iso).toDateString() === new Date().toDateString();

export default function Today() {
  const { shop, jobs, tier } = useBiz();
  const { auth } = useAuth();
  const [tab, setTab] = useState<'open' | 'done'>('open');
  if (!shop) return null;
  const open = jobs.filter((j) => j.stage < 4);
  const done = jobs.filter((j) => j.stage === 4);
  const waiting = open.filter((j) => pendingExtra(j)).length;
  const paidToday = done.filter((j) => isToday(j.payment?.paidAt)).reduce((a, j) => a + (j.payment?.total ?? 0), 0);
  const list = tab === 'open' ? open : done;

  return (
    <Screen
      tabs
      title={shop.name}
      right={<Pill text={`${tier.name} ${Math.round(tier.rate * 1000) / 10}%`} tone="dark" />}
      footer={<Btn label="+ 새로 맡기" onPress={() => router.push('/job/new')} />}>
      {auth.demo ? <DemoBadge text="시연 모드 · 손님에게 실제 알림은 안 가요" /> : null}

      {jobs.length === 0 ? (
        <Card tone="acc">
          <Text style={s.wT}>등록 끝! 이제 손님만 오면 돼요</Text>
          <Text style={s.wB}>1. 가게 QR을 뽑아 계산대에 붙여 두세요. 손님이 찍으면 단골로 연결돼요.</Text>
          <Text style={s.wB}>2. 손님이 오면 아래 ‘새로 맡기’로 번호만 넣고 맡을 때 사진을 찍어요.</Text>
          <Btn label="가게 QR 보기" kind="line" onPress={() => router.push('/qr')} style={{ marginTop: 6 }} />
        </Card>
      ) : (
        <>
          <View style={s.stats}>
            <Stat k="진행 중" v={`${open.length}건`} />
            <Stat k="손님 동의 대기" v={`${waiting}건`} warn={waiting > 0} />
            <Stat k="오늘 결제" v={won(paidToday)} />
          </View>
          <Chips
            options={[
              { value: 'open', label: `진행 중 ${open.length}` },
              { value: 'done', label: `끝난 일 ${done.length}` },
            ]}
            value={tab}
            onChange={setTab}
          />
          {list.length ? (
            list.map((j) => <JobCard key={j.id} job={j} industry={shop.industry} />)
          ) : (
            <Card tone="soft">
              <Text style={s.empty}>{tab === 'open' ? '진행 중인 일이 없어요.' : '아직 끝난 일이 없어요.'}</Text>
            </Card>
          )}
        </>
      )}
      {jobs.length > 0 && tab === 'open' ? <H sub="손님 동의 없이 붙은 추가금은 결제에 들어가지 않아요.">추가금은 동의를 받은 것만</H> : null}
    </Screen>
  );
}

function Stat({ k, v, warn }: { k: string; v: string; warn?: boolean }) {
  return (
    <View style={[s.stat, warn && s.statWarn]}>
      <Text style={s.statK}>{k}</Text>
      <Text style={[s.statV, warn && { color: '#8a5a00' }]}>{v}</Text>
    </View>
  );
}

const s = StyleSheet.create({
  wT: { fontSize: 18, fontWeight: '800', color: C.ink },
  wB: { fontSize: 15, color: C.ink, lineHeight: 22 },
  stats: { flexDirection: 'row', gap: 8 },
  stat: { flex: 1, backgroundColor: C.soft, borderRadius: 14, padding: 12, gap: 2 },
  statWarn: { backgroundColor: '#fff3d6' },
  statK: { fontSize: 12, color: C.mut },
  statV: { fontSize: 17, fontWeight: '800', color: C.ink },
  empty: { fontSize: 15, color: C.mut, textAlign: 'center', paddingVertical: 8 },
});
