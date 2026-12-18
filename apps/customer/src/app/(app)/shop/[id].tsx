import Ionicons from '@expo/vector-icons/Ionicons';
import {
  authorLabel, Btn, chatUnread, colors as C, distText, formatTel, kmTo, hoursSummary, industryOf, openState, priceText, quoteOn, quoteOpen, ratingText, reviewSummary, Screen, useChat, useMarket, visibleReviews, withDefaults,
} from '@matgim/core';
import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { Image, Linking, Pressable, Share, StyleSheet, Text, View } from 'react-native';

import { hereOf, useHere } from '@/features/here';
import { callShop, notify, run, toast } from '@/features/notify';
import { useViewer } from '@/features/viewer';
import { Empty, IND_ICON, Stars } from '@/features/parts';

const dur = (m: number) => (m >= 60 * 24 ? `${Math.round(m / 1440)}일` : m >= 60 ? `${Math.floor(m / 60)}시간${m % 60 ? ` ${m % 60}분` : ''}` : `${m}분`);

/** 공유: 휴대폰 공유 창. 없으면(웹 일부) 보낼 글을 보여 준다. */
async function share(name: string, ind: string, address: string) {
  const message = `${name} (${ind})\n${address}\n맡김 앱 가게 찾기에서 가게 이름으로 찾아 예약할 수 있어요.`;
  try {
    await Share.share({ message, title: name });
  } catch {
    notify('이렇게 보내 보세요', message);
  }
}

/** 가게 화면: 손님이 가격표에서 작업을 골라 바로 예약으로 간다. */
export default function ShopPage() {
  const { id, qr } = useLocalSearchParams<{ id: string; qr?: string }>();
  const { me, shopOf, jobs, likes, toggleLike, viewShop, quotes } = useMarket();
  const { threadForShop } = useChat();
  const m = shopOf(id);
  const viewer = useViewer();
  const here = hereOf(useHere());
  // 최근 본 가게에 남긴다
  useEffect(() => {
    if (id) viewShop(id).catch(() => {});
  }, [id, viewShop]);
  const [pick, setPick] = useState<string | undefined>();
  const [tab, setTab] = useState<'menu' | 'photo' | 'review' | 'info'>('menu');
  if (!m) return <Screen onBack={() => router.back()} title="가게"><Empty icon="storefront-outline" title="가게를 찾지 못했어요" /></Screen>;
  const p = withDefaults(m.shop.profile);
  const ind = industryOf(m.shop.industry);
  const st = openState(p.hours);
  const sum = reviewSummary(m.reviews);
  const reviews = visibleReviews(m.reviews).sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  const visits = jobs.filter((j) => j.shopId === m.shop.id).length;
  const chosen = p.menu.find((x) => x.id === pick);
  const liked = likes.includes(m.shop.id);
  const km = kmTo(here, m);
  const goBook = () =>
    chosen ? router.push({ pathname: '/book/[id]', params: { id: m.shop.id, menu: chosen.id } }) : router.push({ pathname: '/book/[id]', params: { id: m.shop.id } });
  const myQuote = quotes.find((q) => q.shopId === m.shop.id && quoteOpen(q));
  const chatT = threadForShop(m.shop.id);
  /** 지도 앱(없으면 웹)으로. 좌표가 있으면 카카오맵은 바로 길찾기, 없으면 주소로 찾기 */
  const openMap = (to: 'kakao' | 'naver') => {
    const { name, address, lat, lng } = m.shop;
    const url =
      to === 'kakao'
        ? lat != null && lng != null
          ? `https://map.kakao.com/link/to/${encodeURIComponent(name.replace(/,/g, ' '))},${lat},${lng}`
          : `https://map.kakao.com/link/search/${encodeURIComponent(address)}`
        : `https://map.naver.com/p/search/${encodeURIComponent(address)}`;
    Linking.openURL(url).catch(() => toast('지도를 열지 못했어요.', undefined, 'err'));
  };

  return (
    <Screen
      onBack={() => router.back()}
      title={m.shop.name}
      right={
        <View style={s.acts}>
          <Pressable onPress={() => share(m.shop.name, ind.name, m.shop.address)} hitSlop={6} style={s.act} accessibilityRole="button" accessibilityLabel="가게 공유">
            <Ionicons name="share-outline" size={21} color={C.ink} />
          </Pressable>
          <Pressable
            onPress={() => run(async () => toast((await toggleLike(m.shop.id)) ? '찜했어요' : '찜을 풀었어요', '내 정보 › 찜한 가게에서 볼 수 있어요'))}
            hitSlop={6}
            style={s.act}
            accessibilityRole="button"
            accessibilityState={{ selected: liked }}
            accessibilityLabel={liked ? '찜 풀기' : '찜하기'}>
            <Ionicons name={liked ? 'heart' : 'heart-outline'} size={22} color={liked ? '#e03131' : C.ink} />
          </Pressable>
        </View>
      }
      footer={
        <View style={s.two}>
          <Pressable
            onPress={() => router.push({ pathname: '/chat/[shop]', params: { shop: m.shop.id } })}
            style={({ pressed }) => [s.ask, pressed && { opacity: 0.8 }]}
            accessibilityRole="button"
            accessibilityLabel={chatT && chatUnread(chatT, 'customer') ? '가게에 문의 · 새 답 있음' : '가게에 문의'}>
            <Ionicons name="chatbubble-ellipses-outline" size={20} color={C.ink} />
            <Text style={s.askT}>문의</Text>
            {chatT && chatUnread(chatT, 'customer') ? <View style={s.askDot} /> : null}
          </Pressable>
          {quoteOn(m.shop) ? (
            <>
              <Btn label={chosen ? '예약하기' : '예약'} kind="line" onPress={goBook} style={{ flex: 1 }} />
              <Btn
                label={myQuote ? '보낸 견적 요청' : '사진 보내고 견적'}
                onPress={() => (myQuote ? router.push({ pathname: '/quote/[id]', params: { id: myQuote.id } }) : router.push({ pathname: '/quote/new', params: { id: m.shop.id } }))}
                style={{ flex: 1.8 }}
              />
            </>
          ) : (
            <Btn label={chosen ? `${chosen.name} 예약하기` : '작업 고르고 예약하기'} onPress={goBook} style={{ flex: 1 }} />
          )}
        </View>
      }>
      <View style={s.cover}>
        {p.coverUri ? <Image source={{ uri: p.coverUri }} style={s.coverImg} accessibilityLabel={`${m.shop.name} 대표 사진`} /> : null}
      </View>
      <View style={s.head}>
        <View style={s.logo}>
          {p.logoUri ? <Image source={{ uri: p.logoUri }} style={s.logoImg} accessibilityLabel="가게 로고" /> : <Ionicons name={IND_ICON[ind.id]} size={26} color="#fff" />}
        </View>
        <View style={{ flex: 1, gap: 3, minWidth: 0 }}>
          <Text style={s.name}>{m.shop.name}</Text>
          <View style={s.line}>
            <View style={[s.dot, { backgroundColor: st.open ? '#2f9e44' : '#adb5bd' }]} />
            <Text style={[s.state, st.open && { color: '#2b8a3e' }]}>{st.text}</Text>
            {sum.count ? (
              <Text style={s.meta}>
                {'  '}
                <Text style={{ color: '#f59f00' }}>★</Text> {ratingText(sum.avg)} · 후기 {sum.count}
              </Text>
            ) : null}
          </View>
          <Text style={s.meta} numberOfLines={1}>
            {ind.name} · {m.shop.address} {m.shop.addressDetail}
          </Text>
        </View>
      </View>
      {visits ? <Text style={s.visit}>여기에 {visits}번 맡겼어요</Text> : null}
      {qr === '1' ? (
        <Pressable onPress={() => router.push({ pathname: '/s/[id]', params: { id: m.shop.id, now: '1' } })} style={s.qr} accessibilityRole="button">
          <Ionicons name="qr-code-outline" size={22} color={C.accText} />
          <View style={{ flex: 1 }}>
            <Text style={s.qrT}>지금 가게에 와 계세요?</Text>
            <Text style={s.meta}>예약 없이 바로 맡기기 · 사장님 앱에 바로 떠요</Text>
          </View>
          <Ionicons name="chevron-forward" size={18} color="#b4b6bc" />
        </Pressable>
      ) : null}

      {p.tags.length ? (
        <View style={s.tags}>
          {p.tags.map((t) => (
            <Text key={t} style={s.tag}>
              {t}
            </Text>
          ))}
        </View>
      ) : null}

      <View style={s.trust}>
        <Ionicons name="shield-checkmark" size={20} color={C.accText} />
        <View style={{ flex: 1, gap: 2 }}>
          <Text style={s.trustT}>맡김으로 맡기면</Text>
          <Text style={s.trustB}>
            맡길 때 {ind.checks[0]} 사진을 바로 받고, 추가금은 내가 동의해야만 붙어요. {ind.stages[3]}되면 알림이 와요.
          </Text>
        </View>
      </View>

      <View style={s.tabs} accessibilityRole="tablist">
        {(
          [
            ['menu', `가격표 ${p.menu.length}`],
            ['photo', `작업 사진 ${p.gallery.length}`],
            ['review', `후기 ${sum.count}`],
            ['info', '정보'],
          ] as const
        ).map(([k, label]) => (
          <Pressable key={k} onPress={() => setTab(k)} style={[s.tab, tab === k && s.tabOn]} accessibilityRole="tab" accessibilityState={{ selected: tab === k }}>
            <Text style={[s.tabT, tab === k && s.tabTOn]}>{label}</Text>
          </Pressable>
        ))}
      </View>

      {tab === 'menu' ? (
        <View style={{ gap: 8 }} accessibilityRole="radiogroup">
          {p.notice ? <Text style={s.notice}>📢 {p.notice}</Text> : null}
          {p.menu.map((x) => {
            const on = x.id === pick;
            return (
              <Pressable key={x.id} onPress={() => setPick(on ? undefined : x.id)} style={[s.menu, on && s.menuOn]} accessibilityRole="radio" accessibilityState={{ checked: on }} accessibilityLabel={`${x.name} ${priceText(x)}`}>
                <View style={[s.radio, on && s.radioOn]}>{on ? <View style={s.radioDot} /> : null}</View>
                <View style={{ flex: 1, gap: 2 }}>
                  <Text style={s.menuN}>{x.name}</Text>
                  {x.note || x.minutes ? <Text style={s.menuS}>{[x.minutes ? `약 ${dur(x.minutes)}` : '', x.note].filter(Boolean).join(' · ')}</Text> : null}
                </View>
                <Text style={s.menuP}>{x.price ? priceText(x) : '무료'}</Text>
              </Pressable>
            );
          })}
          <Text style={s.small}>“부터”는 보고 나서 금액이 정해져요. 더 드는 일은 사장님이 사진과 함께 물어보고, 내가 동의해야 진행돼요.</Text>
        </View>
      ) : null}

      {tab === 'photo' ? (
        <View style={s.gal}>
          {p.gallery.map((g, i) => (
            <Pressable key={g.id} style={s.galCell} onPress={() => viewer.open(p.gallery.map((k) => k.uri), i)} accessibilityRole="button" accessibilityLabel={`${g.caption || '작업 사진'} 크게 보기`}>
              <Image source={{ uri: g.uri }} style={s.galImg} accessibilityIgnoresInvertColors />
              {g.caption ? <Text style={s.galCap}>{g.caption}</Text> : null}
            </Pressable>
          ))}
          {!p.gallery.length ? <Empty icon="images-outline" title="아직 작업 사진이 없어요" /> : null}
        </View>
      ) : null}

      {tab === 'review' ? (
        <View style={{ gap: 4 }}>
          {sum.count ? (
            <View style={s.rsum}>
              <Text style={s.ravg}>{ratingText(sum.avg)}</Text>
              <View style={{ gap: 2 }}>
                <Stars n={Math.round(sum.avg)} size={16} />
                <Text style={s.meta}>맡김으로 결제한 손님만 쓸 수 있어요</Text>
              </View>
            </View>
          ) : null}
          {reviews.map((r) => (
            <View key={r.id} style={s.rv}>
              <View style={s.rvTop}>
                <Stars n={r.rating} />
                <Text style={s.meta}>
                  {r.service} · {r.customerPhone === me ? '내 후기' : authorLabel(r)}
                </Text>
              </View>
              <Text style={s.rvT}>{r.text}</Text>
              {r.photos.length ? (
                <View style={{ flexDirection: 'row', gap: 6 }}>
                  {r.photos.slice(0, 3).map((u, i) => (
                    <Pressable key={u + i} onPress={() => viewer.open(r.photos, i)} accessibilityRole="button" accessibilityLabel="후기 사진 크게 보기">
                      <Image source={{ uri: u }} style={s.rvImg} accessibilityIgnoresInvertColors />
                    </Pressable>
                  ))}
                </View>
              ) : null}
              {r.points ? <Text style={s.pt}>포인트 지급 후기</Text> : null}
              {r.reply ? (
                <View style={s.reply}>
                  <Text style={s.replyH}>사장님 답글</Text>
                  <Text style={s.replyT}>{r.reply.text}</Text>
                </View>
              ) : null}
              {r.customerPhone !== me ? (
                <Pressable
                  onPress={() => router.push({ pathname: '/review-report/[id]', params: { id: r.id, shop: m.shop.id } })}
                  hitSlop={8}
                  style={s.rvMore}
                  accessibilityRole="button"
                  accessibilityLabel="이 후기 신고·차단">
                  <Ionicons name="flag-outline" size={13} color={C.mut} />
                  <Text style={s.rvMoreT}>신고·차단</Text>
                </Pressable>
              ) : null}
            </View>
          ))}
          {!reviews.length ? <Empty icon="chatbubble-ellipses-outline" title="아직 후기가 없어요" sub="맡김으로 결제한 손님의 후기만 올라와요." /> : null}
        </View>
      ) : null}

      {tab === 'info' ? (
        <View style={{ gap: 14 }}>
          {p.intro ? <Text style={s.intro}>{p.intro}</Text> : null}
          <View style={s.info}>
            <Ionicons name="time-outline" size={18} color={C.mut} />
            <View style={{ flex: 1, gap: 2 }}>
              {hoursSummary(p.hours).map((h) => (
                <Text key={h} style={s.infoT}>
                  {h}
                </Text>
              ))}
              {p.booking.breakFrom ? (
                <Text style={s.infoS}>
                  쉬는 시간 {p.booking.breakFrom}~{p.booking.breakTo}
                </Text>
              ) : null}
            </View>
          </View>
          <View style={s.info}>
            <Ionicons name="location-outline" size={18} color={C.mut} />
            <View style={{ flex: 1, gap: 6 }}>
              <Text style={s.infoT}>
                {m.shop.address} {m.shop.addressDetail}
              </Text>
              {km !== undefined ? <Text style={s.infoS}>지금 위치에서 {distText(km)}</Text> : null}
              <View style={s.maps}>
                <Pressable onPress={() => openMap('kakao')} style={s.mapBtn} accessibilityRole="link" accessibilityLabel="카카오맵으로 길찾기">
                  <Text style={s.mapT}>카카오맵 길찾기</Text>
                </Pressable>
                <Pressable onPress={() => openMap('naver')} style={s.mapBtn} accessibilityRole="link" accessibilityLabel="네이버 지도에서 보기">
                  <Text style={s.mapT}>네이버 지도</Text>
                </Pressable>
              </View>
            </View>
          </View>
          <Pressable onPress={() => callShop(m.shop.phone, formatTel(m.shop.phone))} style={s.info} accessibilityRole="button">
            <Ionicons name="call-outline" size={18} color={C.mut} />
            <Text style={[s.infoT, { flex: 1 }]}>{formatTel(m.shop.phone)}</Text>
            <Text style={s.link}>전화</Text>
          </Pressable>
          <Text style={s.small}>사업자 정보는 맡김이 확인했어요.</Text>
        </View>
      ) : null}
      {viewer.node}
    </Screen>
  );
}

const s = StyleSheet.create({
  two: { flexDirection: 'row', gap: 8 },
  qr: { flexDirection: 'row', alignItems: 'center', gap: 12, backgroundColor: C.accSoft, borderRadius: 14, padding: 14 },
  qrT: { fontSize: 15, fontWeight: '800', color: C.ink },
  rvMore: { flexDirection: 'row', alignItems: 'center', gap: 4, alignSelf: 'flex-end', paddingVertical: 2 },
  rvMoreT: { fontSize: 12, color: C.mut, fontWeight: '600' },
  acts: { flexDirection: 'row', gap: 4 },
  act: { width: 38, height: 38, borderRadius: 19, alignItems: 'center', justifyContent: 'center' },
  cover: { height: 190, marginHorizontal: -20, marginTop: -8, backgroundColor: '#eceef2' },
  coverImg: { width: '100%', height: '100%' },
  head: { flexDirection: 'row', alignItems: 'center', gap: 12, marginTop: -34 },
  logo: { width: 68, height: 68, borderRadius: 34, borderWidth: 3, borderColor: '#fff', backgroundColor: C.ink, alignItems: 'center', justifyContent: 'center', overflow: 'hidden', marginBottom: -20 },
  logoImg: { width: '100%', height: '100%' },
  name: { fontSize: 22, fontWeight: '800', color: C.ink, letterSpacing: -0.4, marginTop: 30 },
  line: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  dot: { width: 8, height: 8, borderRadius: 4 },
  state: { fontSize: 13, fontWeight: '700', color: C.mut },
  meta: { fontSize: 13, color: C.mut },
  visit: { alignSelf: 'flex-start', fontSize: 12, fontWeight: '700', color: C.accText, backgroundColor: C.accSoft, borderRadius: 99, paddingHorizontal: 10, paddingVertical: 4, overflow: 'hidden' },
  tags: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  tag: { fontSize: 12, fontWeight: '600', color: C.ink, borderWidth: 1, borderColor: C.line, borderRadius: 99, paddingHorizontal: 10, paddingVertical: 5, overflow: 'hidden' },
  trust: { flexDirection: 'row', gap: 10, backgroundColor: C.accSoft, borderRadius: 14, padding: 12 },
  trustT: { fontSize: 14, fontWeight: '800', color: C.ink },
  trustB: { fontSize: 13, color: C.mut, lineHeight: 19 },
  tabs: { flexDirection: 'row', borderBottomWidth: 1, borderBottomColor: C.line, marginTop: 4 },
  tab: { flex: 1, alignItems: 'center', paddingVertical: 11, borderBottomWidth: 2, borderBottomColor: 'transparent', marginBottom: -1 },
  tabOn: { borderBottomColor: C.ink },
  tabT: { fontSize: 14, color: C.mut, fontWeight: '600' },
  tabTOn: { color: C.ink, fontWeight: '800' },
  notice: { fontSize: 13, color: C.accText, backgroundColor: C.accSoft, borderRadius: 10, padding: 10, overflow: 'hidden' },
  menu: { flexDirection: 'row', alignItems: 'center', gap: 12, borderWidth: 1, borderColor: C.line, borderRadius: 14, padding: 14 },
  menuOn: { borderColor: C.acc, backgroundColor: C.accSoft },
  radio: { width: 20, height: 20, borderRadius: 10, borderWidth: 2, borderColor: '#c4c6cc', alignItems: 'center', justifyContent: 'center' },
  radioOn: { borderColor: C.acc },
  radioDot: { width: 10, height: 10, borderRadius: 5, backgroundColor: C.acc },
  menuN: { fontSize: 15, fontWeight: '700', color: C.ink },
  menuS: { fontSize: 12, color: C.mut },
  menuP: { fontSize: 15, fontWeight: '800', color: C.ink },
  small: { fontSize: 12, color: C.mut, lineHeight: 18 },
  gal: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  galCell: { width: '48.5%', gap: 4 },
  galImg: { width: '100%', aspectRatio: 1, borderRadius: 12, backgroundColor: C.soft },
  galCap: { fontSize: 12, color: C.mut },
  rsum: { flexDirection: 'row', alignItems: 'center', gap: 12, backgroundColor: C.soft, borderRadius: 14, padding: 14, marginBottom: 4 },
  ravg: { fontSize: 34, fontWeight: '800', color: C.ink },
  rv: { gap: 6, paddingVertical: 12, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: C.line },
  rvTop: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  rvT: { fontSize: 14, color: C.ink, lineHeight: 21 },
  rvImg: { width: 96, height: 76, borderRadius: 10 },
  pt: { fontSize: 11, color: '#9a9da5' },
  reply: { backgroundColor: C.soft, borderRadius: 10, padding: 10, gap: 2 },
  replyH: { fontSize: 12, fontWeight: '700', color: C.mut },
  replyT: { fontSize: 13, color: C.ink, lineHeight: 19 },
  intro: { fontSize: 14, color: C.ink, lineHeight: 22 },
  info: { flexDirection: 'row', gap: 10, alignItems: 'flex-start' },
  infoT: { fontSize: 14, color: C.ink, lineHeight: 20 },
  infoS: { fontSize: 13, color: C.mut },
  maps: { flexDirection: 'row', gap: 6 },
  ask: { width: 58, minHeight: 54, borderRadius: 14, borderWidth: 1, borderColor: C.line, alignItems: 'center', justifyContent: 'center', gap: 1 },
  askT: { fontSize: 11, fontWeight: '700', color: C.ink },
  askDot: { position: 'absolute', top: 8, right: 12, width: 8, height: 8, borderRadius: 4, backgroundColor: '#e03131' },
  mapBtn: { borderWidth: 1, borderColor: C.line, borderRadius: 99, paddingHorizontal: 12, paddingVertical: 6 },
  mapT: { fontSize: 12, fontWeight: '700', color: C.ink },
  link: { fontSize: 14, color: C.accText, fontWeight: '700' },
});
