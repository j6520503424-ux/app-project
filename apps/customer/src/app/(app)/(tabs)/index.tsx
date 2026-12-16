import Ionicons from '@expo/vector-icons/Ionicons';
import {
  byTime, colors as C, commas, dateLabel, DemoBadge, pendingExtra, Pill, Screen, totalOf, useAuth, useMarket, withDefaults, won,
  type Booking, type MarketShop,
} from '@matgim/core';
import { router, type Href } from 'expo-router';
import { Image, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import { MY_BOOKING } from '@/features/booking';
import { Empty, IND_ICON, JobCard, SecHead, type Icon } from '@/features/parts';

const UPCOMING: Booking['status'][] = ['proposed', 'requested', 'confirmed'];

type Todo = { key: string; icon: Icon; tone: 'warn' | 'ok' | 'acc'; title: string; sub: string; cta: string; href: Href };

/** 홈: 내 현황만. 답할 것 · 진행 중인 맡긴 일 · 다가오는 예약 · 다시 맡기기. 가게 찾기·예약은 '가게 찾기' 탭에서. */
export default function Home() {
  const { jobs, bookings, reviews, points, shopOf } = useMarket();
  const { auth } = useAuth();
  const active = jobs
    .filter((j) => j.stage < 4)
    .sort((a, b) => Number(!!pendingExtra(b) || b.stage === 3) - Number(!!pendingExtra(a) || a.stage === 3) || b.updatedAt.localeCompare(a.updatedAt));
  const upcoming = bookings.filter((b) => UPCOMING.includes(b.status)).sort(byTime);
  const done = jobs.filter((j) => j.stage >= 4);
  const noReview = done.filter((j) => !reviews.some((r) => r.jobId === j.id));

  // 내가 답해야 하는 것
  const todos: Todo[] = [];
  for (const j of active) {
    const m = shopOf(j.shopId);
    const x = pendingExtra(j);
    if (!m) continue;
    if (x) todos.push({ key: 'x' + j.id, icon: 'alert-circle', tone: 'warn', title: `${x.title} +${won(x.amount)}`, sub: `추가 작업 동의 · ${m.shop.name}`, cta: '답하기', href: { pathname: '/extra/[id]', params: { id: j.id } } });
    else if (j.stage === 3) todos.push({ key: 'p' + j.id, icon: 'card', tone: 'ok', title: `${won(totalOf(j))} 결제`, sub: `작업 끝 · ${m.shop.name}`, cta: '결제', href: { pathname: '/pay/[id]', params: { id: j.id } } });
  }
  for (const b of upcoming.filter((k) => k.status === 'proposed')) {
    const m = shopOf(b.shopId);
    if (m && b.proposed) todos.push({ key: 'b' + b.id, icon: 'time', tone: 'acc', title: '사장님이 시간을 바꾸자고 했어요', sub: `${m.shop.name} · ${dateLabel(b.proposed.date, true)} ${b.proposed.time}`, cta: '답하기', href: { pathname: '/booking/[id]', params: { id: b.id } } });
  }

  // 다시 맡기기: 끝난 일의 가게 (최근 순, 겹치지 않게)
  const again: MarketShop[] = [];
  for (const j of [...done].sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))) {
    const m = shopOf(j.shopId);
    if (m && !again.includes(m)) again.push(m);
  }

  const nothing = !active.length && !upcoming.length && !done.length;

  return (
    <Screen tabs>
      <View style={s.top}>
        <View style={s.logo}>
          <Text style={s.logoT}>맡</Text>
        </View>
        <Text style={s.hello}>내 맡김</Text>
        <View style={{ flex: 1 }} />
        <Pressable onPress={() => router.navigate('/find')} hitSlop={6} style={s.iconBtn} accessibilityRole="button" accessibilityLabel="가게 찾기">
          <Ionicons name="search" size={20} color={C.ink} />
        </Pressable>
      </View>
      {auth.demo ? <DemoBadge text="시연 모드 · 실제 결제·알림은 없어요" /> : null}

      <View style={s.stats}>
        <Stat label="진행 중" value={`${active.length}건`} onPress={() => router.navigate('/jobs')} hot={active.length > 0} />
        <Stat label="다가오는 예약" value={`${upcoming.length}건`} onPress={() => router.navigate('/bookings')} />
        <Stat label="포인트" value={`${commas(points)}P`} onPress={() => router.push('/points')} />
      </View>

      {nothing ? (
        <Empty icon="sparkles-outline" title="아직 맡긴 일이 없어요" sub="가게를 찾아 예약하면 여기서 진행 상황을 한눈에 볼 수 있어요.">
          <Pressable onPress={() => router.navigate('/find')} style={s.cta} accessibilityRole="button">
            <Text style={s.ctaT}>가게 찾기</Text>
          </Pressable>
        </Empty>
      ) : null}

      {todos.length ? (
        <View style={{ gap: 8 }}>
          <SecHead title={`지금 답해 주세요 ${todos.length}`} />
          {todos.map((t) => (
            <Pressable key={t.key} onPress={() => router.push(t.href)} style={({ pressed }) => [s.todo, s[`todo_${t.tone}`], pressed && { opacity: 0.85 }]} accessibilityRole="button" accessibilityLabel={`${t.title} ${t.sub} ${t.cta}`}>
              <Ionicons name={t.icon} size={20} color={TONE[t.tone]} />
              <View style={{ flex: 1, minWidth: 0 }}>
                <Text style={s.todoT} numberOfLines={1}>
                  {t.title}
                </Text>
                <Text style={s.todoS} numberOfLines={1}>
                  {t.sub}
                </Text>
              </View>
              <View style={[s.todoBtn, { backgroundColor: TONE[t.tone] }]}>
                <Text style={s.todoBtnT}>{t.cta}</Text>
              </View>
            </Pressable>
          ))}
        </View>
      ) : !nothing ? (
        <View style={s.calm}>
          <Ionicons name="checkmark-circle" size={18} color="#2b8a3e" />
          <Text style={s.calmT}>지금 답할 것은 없어요. 진행되면 바로 알려 드려요.</Text>
        </View>
      ) : null}

      {active.length ? (
        <View style={{ gap: 10 }}>
          <SecHead title={`진행 중인 맡긴 일 ${active.length}`} more={done.length ? '끝난 일' : undefined} onMore={() => router.navigate('/jobs')} />
          {active.map((j) => {
            const m = shopOf(j.shopId);
            return m ? <JobCard key={j.id} j={j} m={m} /> : null;
          })}
        </View>
      ) : null}

      {upcoming.length ? (
        <View style={{ gap: 4 }}>
          <SecHead title={`다가오는 예약 ${upcoming.length}`} more="전체" onMore={() => router.navigate('/bookings')} />
          <View style={s.box}>
            {upcoming.slice(0, 3).map((b, i) => {
              const m = shopOf(b.shopId);
              if (!m) return null;
              const lab = MY_BOOKING[b.status];
              return (
                <Pressable key={b.id} onPress={() => router.push({ pathname: '/booking/[id]', params: { id: b.id } })} style={[s.bk, i > 0 && s.bkLine]} accessibilityRole="button" accessibilityLabel={`${m.shop.name} ${dateLabel(b.date)} ${b.time} ${lab.text}`}>
                  <View style={s.bkIco}>
                    <Ionicons name={IND_ICON[m.shop.industry]} size={18} color={C.accText} />
                  </View>
                  <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
                    <Text style={s.bkWhen}>
                      {dateLabel(b.date, true)} {b.time}
                    </Text>
                    <Text style={s.bkShop} numberOfLines={1}>
                      {m.shop.name} · {b.service}
                    </Text>
                    <View style={{ flexDirection: 'row' }}>
                      <Pill text={lab.text} tone={lab.tone} />
                    </View>
                  </View>
                  <Ionicons name="chevron-forward" size={18} color="#b4b6bc" />
                </Pressable>
              );
            })}
          </View>
        </View>
      ) : null}

      {noReview.length ? (
        <Pressable onPress={() => router.push({ pathname: '/review/[id]', params: { id: noReview[0].id } })} style={s.rv} accessibilityRole="button">
          <Ionicons name="gift-outline" size={20} color={C.accText} />
          <View style={{ flex: 1 }}>
            <Text style={s.rvT}>후기 쓰고 500P 받기</Text>
            <Text style={s.rvS} numberOfLines={1}>
              {shopOf(noReview[0].shopId)?.shop.name} · {noReview[0].service}
              {noReview.length > 1 ? ` 외 ${noReview.length - 1}건` : ''}
            </Text>
          </View>
          <Ionicons name="chevron-forward" size={18} color="#b4b6bc" />
        </Pressable>
      ) : null}

      {again.length ? (
        <View style={{ gap: 8 }}>
          <SecHead title="다시 맡기기" />
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 10, paddingRight: 20 }}>
            {again.map((m) => {
              const cover = withDefaults(m.shop.profile).coverUri;
              return (
                <Pressable key={m.shop.id} onPress={() => router.push({ pathname: '/shop/[id]', params: { id: m.shop.id } })} style={s.ag} accessibilityRole="button" accessibilityLabel={`${m.shop.name} 다시 맡기기`}>
                  {cover ? <Image source={{ uri: cover }} style={s.agImg} accessibilityIgnoresInvertColors /> : <View style={s.agImg} />}
                  <Text style={s.agT} numberOfLines={1}>
                    {m.shop.name}
                  </Text>
                  <Text style={s.agL}>예약하기 ›</Text>
                </Pressable>
              );
            })}
          </ScrollView>
        </View>
      ) : null}
    </Screen>
  );
}

const TONE = { warn: '#d9480f', ok: '#2b8a3e', acc: C.accText };

function Stat({ label, value, onPress, hot }: { label: string; value: string; onPress: () => void; hot?: boolean }) {
  return (
    <Pressable onPress={onPress} style={({ pressed }) => [s.stat, hot && s.statHot, pressed && { opacity: 0.85 }]} accessibilityRole="button" accessibilityLabel={`${label} ${value}`}>
      <Text style={[s.statK, hot && { color: '#ffd8c2' }]}>{label}</Text>
      <Text style={[s.statV, hot && { color: '#fff' }]}>{value}</Text>
    </Pressable>
  );
}

const s = StyleSheet.create({
  top: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingTop: 4 },
  logo: { width: 32, height: 32, borderRadius: 10, backgroundColor: C.acc, alignItems: 'center', justifyContent: 'center' },
  logoT: { color: '#fff', fontWeight: '900', fontSize: 17 },
  hello: { fontSize: 20, fontWeight: '800', color: C.ink, letterSpacing: -0.4 },
  iconBtn: { width: 40, height: 40, borderRadius: 20, backgroundColor: C.soft, alignItems: 'center', justifyContent: 'center' },
  stats: { flexDirection: 'row', gap: 8 },
  stat: { flex: 1, borderRadius: 16, backgroundColor: C.soft, paddingVertical: 12, paddingHorizontal: 12, gap: 4 },
  statHot: { backgroundColor: C.ink },
  statK: { fontSize: 12, color: C.mut, fontWeight: '600' },
  statV: { fontSize: 19, color: C.ink, fontWeight: '800' },
  cta: { marginTop: 12, backgroundColor: C.acc, borderRadius: 99, paddingHorizontal: 22, paddingVertical: 11 },
  ctaT: { color: '#fff', fontSize: 15, fontWeight: '800' },
  todo: { flexDirection: 'row', alignItems: 'center', gap: 10, borderRadius: 14, padding: 12, borderWidth: 1 },
  todo_warn: { backgroundColor: '#fff4e0', borderColor: '#ffd8a8' },
  todo_ok: { backgroundColor: '#ebfbee', borderColor: '#b2f2bb' },
  todo_acc: { backgroundColor: C.accSoft, borderColor: '#ffd8c2' },
  todoT: { fontSize: 15, fontWeight: '800', color: C.ink },
  todoS: { fontSize: 13, color: C.mut, marginTop: 1 },
  todoBtn: { borderRadius: 10, paddingHorizontal: 12, paddingVertical: 8 },
  todoBtnT: { color: '#fff', fontSize: 13, fontWeight: '800' },
  calm: { flexDirection: 'row', alignItems: 'center', gap: 8, backgroundColor: '#f4fbf5', borderRadius: 12, padding: 12 },
  calmT: { flex: 1, fontSize: 14, color: C.ink },
  box: { borderWidth: 1, borderColor: C.line, borderRadius: 16, paddingHorizontal: 12 },
  bk: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 12 },
  bkLine: { borderTopWidth: 1, borderTopColor: C.line },
  bkIco: { width: 36, height: 36, borderRadius: 11, backgroundColor: C.accSoft, alignItems: 'center', justifyContent: 'center' },
  bkWhen: { fontSize: 15, fontWeight: '800', color: C.ink },
  bkShop: { fontSize: 13, color: C.mut, marginTop: 1 },
  rv: { flexDirection: 'row', alignItems: 'center', gap: 10, backgroundColor: C.accSoft, borderRadius: 14, padding: 14 },
  rvT: { fontSize: 15, fontWeight: '800', color: C.ink },
  rvS: { fontSize: 13, color: C.mut, marginTop: 1 },
  ag: { width: 132, gap: 4 },
  agImg: { width: 132, height: 88, borderRadius: 12, backgroundColor: C.soft },
  agT: { fontSize: 14, fontWeight: '700', color: C.ink },
  agL: { fontSize: 13, fontWeight: '700', color: C.accText },
});
