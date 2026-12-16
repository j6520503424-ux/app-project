import { BOOKING_LABEL, Btn, byTime, Card, Chips, colors as C, DemoBadge, H, pendingExtra, Pill, Screen, useAuth, useBiz, won, ymd } from '@matgim/core';
import { router } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { JobCard } from '@/features/job-card';

const isToday = (iso?: string) => !!iso && new Date(iso).toDateString() === new Date().toDateString();

export default function Today() {
  const { shop, jobs, tier, bookings, profile } = useBiz();
  const { auth } = useAuth();
  const [tab, setTab] = useState<'open' | 'done'>('open');
  if (!shop) return null;
  const open = jobs.filter((j) => j.stage < 4);
  const done = jobs.filter((j) => j.stage === 4);
  const waiting = open.filter((j) => pendingExtra(j)).length;
  const paidToday = done.filter((j) => isToday(j.payment?.paidAt)).reduce((a, j) => a + (j.payment?.total ?? 0), 0);
  const list = tab === 'open' ? open : done;
  const today = ymd(new Date());
  const todays = bookings.filter((b) => b.date === today && b.status === 'confirmed').sort(byTime);
  const asks = bookings.filter((b) => b.status === 'requested').length;

  return (
    <Screen
      tabs
      title={shop.name}
      right={<Pill text={`${tier.name} ${Math.round(tier.rate * 1000) / 10}%`} tone="dark" />}
      footer={<Btn label="예약 없이 온 손님 접수" kind="line" onPress={() => router.push('/walkin')} />}>
      {auth.demo ? <DemoBadge text="시연 모드 · 손님에게 실제 알림은 안 가요" /> : null}

      {asks ? (
        <Card tone="acc" onPress={() => router.push('/bookings')} label={`새 예약 요청 ${asks}건`}>
          <Text style={s.askT}>새 예약 요청 {asks}건</Text>
          <Text style={s.askB}>수락하면 손님에게 확정 알림이 가요 ›</Text>
        </Card>
      ) : null}
      {todays.length ? (
        <>
          <H sub="손님이 오면 눌러서 ‘도착 · 접수’ 하세요.">{`오늘 올 예약 ${todays.length}`}</H>
          {todays.slice(0, 4).map((b) => (
            <Card key={b.id} onPress={() => router.push({ pathname: '/booking/[id]', params: { id: b.id } })} label={`${b.time} ${b.item}`}>
              <View style={s.bk}>
                <Text style={s.bkT}>{b.time}</Text>
                <View style={{ flex: 1 }}>
                  <Text style={s.bkI} numberOfLines={1}>{b.item}</Text>
                  <Text style={s.bkS} numberOfLines={1}>{b.service}</Text>
                </View>
                <Pill text={BOOKING_LABEL[b.status].text} tone="ok" />
              </View>
            </Card>
          ))}
        </>
      ) : null}
      {!profile.menu.length ? (
        <Card tone="soft" onPress={() => router.push('/profile/menu')} label="가격표 넣기">
          <Text style={s.askT}>가격표를 넣어야 예약을 받을 수 있어요</Text>
          <Text style={s.askB}>손님은 가격표에서 작업을 골라 예약해요 ›</Text>
        </Card>
      ) : null}

      {jobs.length === 0 ? (
        <Card tone="acc">
          <Text style={s.wT}>등록 끝! 이제 손님만 오면 돼요</Text>
          <Text style={s.wB}>1. ‘가게 꾸미기’에서 가격표와 영업시간을 넣으면 손님이 앱에서 예약해요.</Text>
          <Text style={s.wB}>2. 가게 QR을 뽑아 계산대에 붙여 두세요. 예약 없이 온 손님도 찍어서 바로 접수해요.</Text>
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
  askT: { fontSize: 16, fontWeight: '800', color: C.ink },
  askB: { fontSize: 13, color: C.mut },
  bk: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  bkT: { fontSize: 17, fontWeight: '800', color: C.accText, width: 52 },
  bkI: { fontSize: 16, fontWeight: '700', color: C.ink },
  bkS: { fontSize: 13, color: C.mut },
  wB: { fontSize: 15, color: C.ink, lineHeight: 22 },
  stats: { flexDirection: 'row', gap: 8 },
  stat: { flex: 1, backgroundColor: C.soft, borderRadius: 14, padding: 12, gap: 2 },
  statWarn: { backgroundColor: '#fff3d6' },
  statK: { fontSize: 12, color: C.mut },
  statV: { fontSize: 17, fontWeight: '800', color: C.ink },
  empty: { fontSize: 15, color: C.mut, textAlign: 'center', paddingVertical: 8 },
});
