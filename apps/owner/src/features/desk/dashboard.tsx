import Ionicons from '@expo/vector-icons/Ionicons';
import {
  BOOKING_LABEL, byTime, colors as C, DemoBadge, industryOf, maskKrPhone, nextPayout, nextTierOf, pct, pendingExtra, promoLeft, Pill, ratingText, replyLeft,
  quoteView, reviewSummary, Screen, totalOf, useAuth, useBiz, visibleReviews, won, ymd, type Booking, type Job,
} from '@matgim/core';
import { router, type Href } from 'expo-router';
import type { ReactNode } from 'react';
import { Pressable, StyleSheet, Text, View, type ViewStyle } from 'react-native';

import { run } from '@/features/notify';
import { Bars, type Bar, type Hov } from './bars';

type Icon = keyof typeof Ionicons.glyphMap;
const sameDay = (a: Date, b: Date) => a.toDateString() === b.toDateString();
const mmdd = (ymdStr: string) => `${Number(ymdStr.slice(5, 7))}/${Number(ymdStr.slice(8, 10))}`;
const leftText = (m: number) => (m <= 0 ? '곧 자동 취소' : m < 60 ? `${m}분 남음` : `${Math.floor(m / 60)}시간 남음`);
const short = (item: string) => item.split(' · ')[0];

/** PC 첫 화면: 오늘 숫자 · 오늘 예약 · 지금 할 일 · 진행 단계 · 정산 · 매출 · 후기를 한 화면에. */
export function Dashboard() {
  const { shop, jobs, bookings, reviews, tier, stats, profile, checkIn, quotes } = useBiz();
  const { auth } = useAuth();
  if (!shop) return null;
  const st = industryOf(shop.industry).stages;
  const now = new Date();
  const today = ymd(now);
  const open = jobs.filter((j) => j.stage < 4);
  const paid = jobs.filter((j): j is Job & { payment: NonNullable<Job['payment']> } => !!j.payment);
  const paidToday = paid.filter((j) => sameDay(new Date(j.payment.paidAt), now));
  const month = paid.filter((j) => new Date(j.payment.paidAt).getMonth() === now.getMonth() && new Date(j.payment.paidAt).getFullYear() === now.getFullYear());
  const monthSum = month.reduce((a, j) => a + j.payment.total - (j.payment.refunded ?? 0), 0);
  const waiting = open.filter((j) => pendingExtra(j));
  const asks = bookings.filter((b) => b.status === 'requested').sort(byTime);
  const soonest = Math.min(...asks.map((b) => replyLeft(b, profile.booking) ?? 1e9));
  const todays = bookings.filter((b) => b.date === today && ['confirmed', 'done', 'requested', 'proposed'].includes(b.status)).sort(byTime);
  const nextUp = todays.find((b) => b.status === 'confirmed');

  // 다음 입금
  const np = nextPayout(jobs, now);
  const payDate = np.date;
  const paySum = Math.max(0, np.sum);
  const next = nextTierOf(stats);

  // 최근 14일 매출
  const bars: Bar[] = Array.from({ length: 14 }, (_, i) => {
    const d = new Date(now);
    d.setDate(d.getDate() - (13 - i));
    const list = paid.filter((j) => sameDay(new Date(j.payment.paidAt), d));
    return {
      key: d.toDateString(),
      label: i === 13 ? '오늘' : `${d.getMonth() + 1}/${d.getDate()}`,
      long: d.toLocaleDateString('ko-KR', { month: 'long', day: 'numeric', weekday: 'short' }),
      value: list.reduce((a, j) => a + j.payment.total, 0),
      count: list.length,
      strong: i === 13,
    };
  });
  const sum14 = bars.reduce((a, b) => a + b.value, 0);
  const cnt14 = bars.reduce((a, b) => a + b.count, 0);

  // 지금 할 일
  type Todo = { key: string; icon: Icon; warn?: boolean; title: string; sub: string; tag?: string; href: Href };
  const todos: Todo[] = [
    ...asks.map((b): Todo => ({
      key: b.id, icon: 'chatbubble-ellipses-outline', warn: true, title: `예약 요청 답하기 · ${short(b.item)}`,
      sub: `${mmdd(b.date)} ${b.time} · ${b.service}`, tag: leftText(replyLeft(b, profile.booking) ?? 999), href: { pathname: '/booking/[id]', params: { id: b.id } },
    })),
    ...quotes.filter((q) => quoteView(q) === 'requested').map((q): Todo => ({
      key: q.id, icon: 'document-text-outline', warn: true, title: `견적 요청 답하기 · ${q.title}`, sub: [q.area, q.photos.length ? `사진 ${q.photos.length}장` : ''].filter(Boolean).join(' · '),
      href: { pathname: '/quote/[id]', params: { id: q.id } },
    })),
    ...quotes.filter((q) => quoteView(q) === 'visit' && q.visit).map((q): Todo => ({
      key: q.id, icon: 'walk-outline', title: `견적 방문 · ${q.title}`, sub: `${mmdd(q.visit!.date)} ${q.visit!.time} · 다녀와서 견적서 보내기`, href: { pathname: '/quote/[id]', params: { id: q.id } },
    })),
    ...open.filter((j) => j.stage === 0).map((j): Todo => ({
      key: j.id, icon: 'camera-outline', title: `${st[1]} 사진 찍기 · ${short(j.item)}`, sub: j.service, href: { pathname: '/job/[id]', params: { id: j.id } },
    })),
    ...open.filter((j) => j.stage === 3).map((j): Todo => ({
      key: j.id, icon: 'card-outline', title: `결제 기다림 · ${short(j.item)}`, sub: `${won(totalOf(j))} · 완료 알림 보냄`, href: { pathname: '/job/[id]', params: { id: j.id } },
    })),
    ...waiting.map((j): Todo => {
      const x = pendingExtra(j)!;
      return { key: j.id + 'x', icon: 'hourglass-outline', title: `손님 동의 기다림 · ${short(j.item)}`, sub: `${x.title} ${won(x.amount)}`, href: { pathname: '/job/[id]', params: { id: j.id } } };
    }),
    ...bookings.filter((b) => b.status === 'proposed').map((b): Todo => ({
      key: b.id, icon: 'time-outline', title: `바꾼 시간 답 기다림 · ${short(b.item)}`, sub: b.proposed ? `${mmdd(b.proposed.date)} ${b.proposed.time}로 제안` : b.service, href: { pathname: '/booking/[id]', params: { id: b.id } },
    })),
    ...visibleReviews(reviews).filter((r) => !r.reply).map((r): Todo => ({
      key: r.id, icon: 'star-outline', title: `후기 답글 · ★${r.rating} ${r.service}`, sub: r.text, href: { pathname: '/review/[id]', params: { id: r.id } },
    })),
  ];

  const rs = reviewSummary(reviews);
  const latest = [...visibleReviews(reviews)].sort((a, b) => b.createdAt.localeCompare(a.createdAt)).slice(0, 3);
  const greet = now.getHours() < 12 ? '좋은 아침이에요' : now.getHours() < 18 ? '오늘도 수고 많으세요' : '오늘 하루 마무리해요';

  return (
    <Screen tabs wide>
      {/* 머리 */}
      <View style={s.top}>
        <View style={{ flex: 1, gap: 2 }}>
          <Text style={s.date}>{now.toLocaleDateString('ko-KR', { year: 'numeric', month: 'long', day: 'numeric', weekday: 'long' })}</Text>
          <Text style={s.hello} accessibilityRole="header">
            {shop.ownerName ? `${shop.ownerName}님, ` : ''}
            {greet}
          </Text>
        </View>
        {auth.demo ? <DemoBadge text="시연 모드 · 손님에게 실제 알림은 안 가요" /> : null}
        <TopBtn icon="qr-code-outline" label="가게 QR" onPress={() => router.push('/qr')} />
        <TopBtn icon="walk-outline" label="예약 없이 온 손님 접수" primary onPress={() => router.push('/walkin')} />
      </View>

      {/* 숫자 */}
      <View style={s.kpis}>
        <Kpi k="오늘 결제" v={won(paidToday.reduce((a, j) => a + j.payment.total, 0))} sub={`${paidToday.length}건`} href="/settle" />
        <Kpi k="진행 중" v={`${open.length}건`} sub={`결제 기다림 ${open.filter((j) => j.stage === 3).length}건`} href="/board" />
        <Kpi k="손님 동의 대기" v={`${waiting.length}건`} sub="추가 작업 답을 기다려요" warn={waiting.length > 0} href="/board" />
        <Kpi k="답할 예약" v={`${asks.length}건`} sub={asks.length ? leftText(soonest) : '새 요청 없음'} warn={asks.length > 0} href="/bookings" />
        <Kpi k={`${now.getMonth() + 1}월 매출`} v={won(monthSum)} sub={`결제 ${month.length}건 · 수수료 ${pct(tier.rate)}`} href="/settle" />
      </View>

      <View style={s.row}>
        {/* 오늘 예약 */}
        <Panel title="오늘 예약" count={todays.length} more={{ label: '예약 전체', href: '/bookings' }} style={{ flex: 1.15 }}>
          {todays.length ? (
            todays.map((b) => (
              <BookingRow
                key={b.id}
                b={b}
                next={b.id === nextUp?.id}
                onCheckIn={() =>
                  run(async () => {
                    const j = await checkIn(b.id);
                    router.push({ pathname: '/job/[id]', params: { id: j.id } });
                  })
                }
              />
            ))
          ) : (
            <Empty text="오늘 남은 예약이 없어요." />
          )}
        </Panel>

        {/* 지금 할 일 */}
        <Panel title="지금 할 일" count={todos.length} style={{ flex: 1.15 }}>
          {todos.length ? (
            <>
              {todos.slice(0, 7).map((t) => (
                <Line key={t.key} onPress={() => router.push(t.href)} label={t.title}>
                  <View style={[s.ico, t.warn && s.icoWarn]}>
                    <Ionicons name={t.icon} size={16} color={t.warn ? C.accText : C.ink} />
                  </View>
                  <View style={{ flex: 1, gap: 1 }}>
                    <Text style={s.lineT} numberOfLines={1}>
                      {t.title}
                    </Text>
                    <Text style={s.lineS} numberOfLines={1}>
                      {t.sub}
                    </Text>
                  </View>
                  {t.tag ? <Text style={s.tag}>{t.tag}</Text> : null}
                  <Ionicons name="chevron-forward" size={15} color="#b4b6bc" />
                </Line>
              ))}
              {todos.length > 7 ? <Text style={s.moreT}>그 밖에 {todos.length - 7}건</Text> : null}
            </>
          ) : (
            <Empty text="지금 할 일이 없어요. 손님을 기다려요." />
          )}
        </Panel>

        <View style={{ flex: 1, gap: 16 }}>
          {/* 진행 단계 */}
          <Panel title="진행 단계" more={{ label: '보드', href: '/board' }}>
            <View style={s.pipe}>
              {[0, 1, 2, 3].map((n) => {
                const c = open.filter((j) => j.stage === n).length;
                return (
                  <Pressable key={n} onPress={() => router.push('/board')} style={({ hovered }: Hov) => [s.pipeB, hovered && { backgroundColor: '#efeff2' }]} accessibilityRole="button" accessibilityLabel={`${n === 0 ? '접수' : st[n]} ${c}건`}>
                    <Text style={[s.pipeN, !c && { color: '#b4b6bc' }]}>{c}</Text>
                    <Text style={s.pipeK} numberOfLines={1}>
                      {n === 0 ? '접수' : n === 3 ? '결제 대기' : st[n]}
                    </Text>
                  </Pressable>
                );
              })}
            </View>
          </Panel>
          {/* 정산 */}
          <Pressable onPress={() => router.push('/settle')} style={({ hovered }: Hov) => [s.pay, hovered && { opacity: 0.92 }]} accessibilityRole="button" accessibilityLabel="정산 보기">
            <Text style={s.payK}>{payDate ? `다음 입금 · ${new Date(payDate).toLocaleDateString('ko-KR', { month: 'long', day: 'numeric', weekday: 'short' })}` : '다음 입금'}</Text>
            <Text style={s.payV}>{won(paySum)}</Text>
            {np.refunds ? <Text style={s.payS}>환불 {won(np.refunds)}을 뺀 금액</Text> : null}
            <View style={s.payHr} />
            <Text style={s.payS}>
              {tier.promo ? (tier.promo.founding ? `창립 가게 ${tier.promo.founding}호 · 맡김 수수료 0원 (카드 ${pct(tier.rate)}만) · ${promoLeft(tier.promo)}` : `${tier.name} · 수수료 ${pct(tier.rate)} · ${promoLeft(tier.promo)}`) : `${tier.name} 등급 · 수수료 ${pct(tier.rate)}`}
            </Text>
            {next && !tier.promo ? (
              <>
                <View style={s.meter}>
                  <View style={[s.meterOn, { width: `${Math.round(next.progress * 100)}%` }]} />
                </View>
                <Text style={s.payS}>
                  {next.tier.name}까지 {next.needs.join(' · ')} → 수수료 {pct(next.tier.rate)}
                </Text>
              </>
            ) : (
              <Text style={s.payS}>가장 낮은 수수료를 받고 있어요</Text>
            )}
          </Pressable>
        </View>
      </View>

      <View style={s.row}>
        <Panel title="최근 14일 매출" style={{ flex: 2.3 }} right={<Text style={s.sum}>합계 {won(sum14)} · 결제 {cnt14}건</Text>}>
          <Bars data={bars} />
          <Text style={s.chartNote}>맡김으로 결제된 금액이에요 (추가 작업 포함, 수수료 빼기 전).</Text>
        </Panel>

        <Panel title="후기" count={rs.count} more={{ label: '후기 관리', href: '/profile' }} style={{ flex: 1 }}>
          <View style={s.rsTop}>
            <Text style={s.rsAvg}>{rs.count ? ratingText(rs.avg) : '–'}</Text>
            <View style={{ gap: 2 }}>
              <Text style={s.stars}>{'★★★★★'.slice(0, Math.round(rs.avg))}<Text style={{ color: '#dcdde1' }}>{'★★★★★'.slice(Math.round(rs.avg))}</Text></Text>
              <Text style={s.lineS}>답글 기다림 {rs.unreplied}개</Text>
            </View>
          </View>
          {latest.map((r) => (
            <Line key={r.id} onPress={() => router.push({ pathname: '/review/[id]', params: { id: r.id } })} label={`후기 ${r.rating}점 ${r.text}`}>
              <View style={{ flex: 1, gap: 2 }}>
                <Text style={s.lineS} numberOfLines={1}>
                  <Text style={s.starSm}>{'★'.repeat(r.rating)}</Text> {r.service} · {maskKrPhone(r.customerPhone)}
                </Text>
                <Text style={s.lineT2} numberOfLines={2}>
                  {r.text}
                </Text>
              </View>
              {r.reply ? <Pill text="답글 함" tone="mut" /> : <Pill text="답글 대기" tone="acc" />}
            </Line>
          ))}
          {!latest.length ? <Empty text="아직 후기가 없어요." /> : null}
        </Panel>
      </View>
    </Screen>
  );
}

function TopBtn({ icon, label, onPress, primary }: { icon: Icon; label: string; onPress: () => void; primary?: boolean }) {
  return (
    <Pressable onPress={onPress} style={({ hovered, pressed }: Hov) => [s.tb, primary && s.tbP, (hovered || pressed) && { opacity: 0.88 }]} accessibilityRole="button">
      <Ionicons name={icon} size={17} color={primary ? '#fff' : C.ink} />
      <Text style={[s.tbT, primary && { color: '#fff' }]}>{label}</Text>
    </Pressable>
  );
}

function Kpi({ k, v, sub, warn, href }: { k: string; v: string; sub: string; warn?: boolean; href: Href }) {
  return (
    <Pressable onPress={() => router.push(href)} style={({ hovered }: Hov) => [s.kpi, warn && s.kpiWarn, hovered && s.kpiHover]} accessibilityRole="button" accessibilityLabel={`${k} ${v}`}>
      <Text style={s.kpiK}>{k}</Text>
      <Text style={[s.kpiV, warn && { color: '#8a4a00' }]} numberOfLines={1}>
        {v}
      </Text>
      <Text style={[s.kpiS, warn && { color: '#8a4a00' }]} numberOfLines={1}>
        {sub}
      </Text>
    </Pressable>
  );
}

function Panel({ title, count, more, right, style, children }: { title: string; count?: number; more?: { label: string; href: Href }; right?: ReactNode; style?: ViewStyle; children: ReactNode }) {
  return (
    <View style={[s.panel, style]}>
      <View style={s.pHead}>
        <Text style={s.pT} accessibilityRole="header">
          {title}
          {count !== undefined ? <Text style={s.pC}> {count}</Text> : null}
        </Text>
        <View style={{ flex: 1 }} />
        {right}
        {more ? (
          <Pressable onPress={() => router.push(more.href)} hitSlop={6} accessibilityRole="link">
            <Text style={s.pMore}>{more.label} ›</Text>
          </Pressable>
        ) : null}
      </View>
      {children}
    </View>
  );
}

function Line({ children, onPress, label }: { children: ReactNode; onPress: () => void; label: string }) {
  return (
    <Pressable onPress={onPress} style={({ hovered, pressed }: Hov) => [s.line, (hovered || pressed) && s.lineHover]} accessibilityRole="button" accessibilityLabel={label}>
      {children}
    </Pressable>
  );
}

function BookingRow({ b, next, onCheckIn }: { b: Booking; next: boolean; onCheckIn: () => void }) {
  const lab = BOOKING_LABEL[b.status];
  return (
    <Line onPress={() => router.push({ pathname: '/booking/[id]', params: { id: b.id } })} label={`${b.time} ${b.item} ${b.service} ${lab.text}`}>
      <Text style={[s.time, next && { color: C.accText }]}>{b.time}</Text>
      <View style={{ flex: 1, gap: 1 }}>
        <Text style={s.lineT} numberOfLines={1}>
          {short(b.item)} · {b.service}
        </Text>
        <Text style={s.lineS} numberOfLines={1}>
          {b.minutes}분 · {maskKrPhone(b.customerPhone)}
          {b.request ? ` · “${b.request}”` : ''}
        </Text>
      </View>
      {next ? (
        <Pressable onPress={onCheckIn} style={({ hovered }: Hov) => [s.checkin, hovered && { opacity: 0.88 }]} accessibilityRole="button" accessibilityLabel={`${b.time} ${b.item} 도착 접수`}>
          <Text style={s.checkinT}>도착 · 접수</Text>
        </Pressable>
      ) : (
        <Pill text={lab.text} tone={lab.tone} />
      )}
    </Line>
  );
}

function Empty({ text }: { text: string }) {
  return <Text style={s.empty}>{text}</Text>;
}

const s = StyleSheet.create({
  top: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingTop: 8 },
  date: { fontSize: 14, color: C.mut, fontWeight: '600' },
  hello: { fontSize: 26, fontWeight: '800', color: C.ink, letterSpacing: -0.5 },
  tb: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 14, height: 40, borderRadius: 12, borderWidth: 1, borderColor: C.line, backgroundColor: '#fff' },
  tbP: { backgroundColor: C.acc, borderColor: C.acc },
  tbT: { fontSize: 14, fontWeight: '700', color: C.ink },

  kpis: { flexDirection: 'row', gap: 12, marginTop: 4 },
  kpi: { flex: 1, backgroundColor: C.soft, borderRadius: 16, padding: 16, gap: 4, minWidth: 0 },
  kpiWarn: { backgroundColor: '#fff1dc' },
  kpiHover: { backgroundColor: '#efeff2' },
  kpiK: { fontSize: 13, color: C.mut, fontWeight: '600' },
  kpiV: { fontSize: 24, fontWeight: '800', color: C.ink, letterSpacing: -0.5 },
  kpiS: { fontSize: 12, color: C.mut },

  row: { flexDirection: 'row', gap: 16, alignItems: 'flex-start' },
  panel: { backgroundColor: '#fff', borderRadius: 18, borderWidth: 1, borderColor: C.line, padding: 18, gap: 6, minWidth: 0 },
  pHead: { flexDirection: 'row', alignItems: 'center', gap: 10, marginBottom: 6 },
  pT: { fontSize: 17, fontWeight: '800', color: C.ink },
  pC: { color: C.accText },
  pMore: { fontSize: 13, color: C.mut, fontWeight: '600' },

  line: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 10, paddingHorizontal: 8, marginHorizontal: -8, borderRadius: 10 },
  lineHover: { backgroundColor: C.soft },
  lineT: { fontSize: 14, fontWeight: '700', color: C.ink },
  lineT2: { fontSize: 14, color: C.ink, lineHeight: 20 },
  lineS: { fontSize: 12, color: C.mut },
  time: { width: 50, fontSize: 16, fontWeight: '800', color: C.ink },
  ico: { width: 30, height: 30, borderRadius: 9, backgroundColor: C.soft, alignItems: 'center', justifyContent: 'center' },
  icoWarn: { backgroundColor: C.accSoft },
  tag: { fontSize: 12, fontWeight: '700', color: C.accText },
  moreT: { fontSize: 12, color: C.mut, textAlign: 'center', paddingTop: 6 },
  checkin: { backgroundColor: C.acc, borderRadius: 10, paddingHorizontal: 12, paddingVertical: 8 },
  checkinT: { color: '#fff', fontSize: 13, fontWeight: '800' },
  empty: { fontSize: 14, color: C.mut, paddingVertical: 18, textAlign: 'center' },

  pipe: { flexDirection: 'row', gap: 8 },
  pipeB: { flex: 1, backgroundColor: C.soft, borderRadius: 12, paddingVertical: 12, alignItems: 'center', gap: 2, minWidth: 0 },
  pipeN: { fontSize: 22, fontWeight: '800', color: C.ink },
  pipeK: { fontSize: 12, color: C.mut, fontWeight: '600' },

  pay: { backgroundColor: C.ink, borderRadius: 18, padding: 18, gap: 4 },
  payK: { fontSize: 13, color: '#9a9da5', fontWeight: '600' },
  payV: { fontSize: 28, fontWeight: '800', color: '#fff', letterSpacing: -0.5 },
  payHr: { height: 1, backgroundColor: '#2e3037', marginVertical: 8 },
  payS: { fontSize: 13, color: '#c9cbd1' },
  meter: { height: 6, borderRadius: 3, backgroundColor: '#3a3c44', overflow: 'hidden', marginVertical: 4 },
  meterOn: { height: '100%', backgroundColor: C.acc, borderRadius: 3 },

  sum: { fontSize: 13, color: C.mut, fontWeight: '600' },
  chartNote: { fontSize: 12, color: C.mut, marginTop: 8 },

  rsTop: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingBottom: 6 },
  rsAvg: { fontSize: 36, fontWeight: '800', color: C.ink, letterSpacing: -1 },
  stars: { fontSize: 16, color: '#f59f00', letterSpacing: 1 },
  starSm: { color: '#f59f00' },
});
