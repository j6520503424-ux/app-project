import Ionicons from '@expo/vector-icons/Ionicons';
import { Btn, colors as C, Field, industryOf, priceText, Screen, useMarket, withDefaults, won, josa } from '@matgim/core';
import { Redirect, router, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { run } from '@/features/notify';
import { Empty } from '@/features/parts';

/**
 * 가게 QR (matgim.app/s/가게id). 앱이 이 주소로 열린다.
 *  - ?now=1 (사장님 앱 '예약 없이 온 손님' QR): 지금 가게에서 바로 접수
 *  - 그 밖 (계산대·문자로 받은 가게 QR): 가게 화면으로 가서, 가게에 와 있으면 바로 접수할 수 있게
 * 사장님은 입력하지 않는다. 손님이 작업을 고르고 맡길 것을 적으면 사장님 '맡은 일'에 바로 뜬다.
 */
export default function ShopQr() {
  const p = useLocalSearchParams<{ id: string; now?: string }>();
  const { shopOf, jobs, walkIn, likes, toggleLike } = useMarket();
  const m = shopOf(p.id);
  const prof = withDefaults(m?.shop.profile);
  const ind = industryOf(m?.shop.industry);
  const menu = prof.menu.filter((x) => x.price > 0);
  const [menuId, setMenuId] = useState<string | undefined>(menu.length === 1 ? menu[0].id : undefined);
  const known = [...new Set(jobs.filter((j) => shopOf(j.shopId)?.shop.industry === m?.shop.industry).map((j) => j.item))].slice(0, 4);
  const [item, setItem] = useState(known[0] ?? '');
  const [request, setRequest] = useState('');
  const [busy, setBusy] = useState(false);
  // 가게 QR을 찍은 손님은 찜 목록에 남겨 둔다 (다음에 찾기 쉽게)
  const liked = !!m && likes.includes(m.shop.id);
  useEffect(() => {
    if (m && !liked) toggleLike(m.shop.id).catch(() => {});
    // 처음 열 때 한 번만
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [m?.shop.id]);

  if (!m) return <Screen onBack={() => router.back()} title="가게 QR"><Empty icon="storefront-outline" title="가게를 찾지 못했어요" /></Screen>;
  if (p.now !== '1') return <Redirect href={{ pathname: '/shop/[id]', params: { id: m.shop.id, qr: '1' } }} />;

  // 이 가게에 아직 맡기 전인 접수가 있으면 그것을 보여 준다
  const open = jobs.find((j) => j.shopId === m.shop.id && j.walkIn && j.stage === 0);
  const chosen = menu.find((x) => x.id === menuId);
  const ready = !!chosen && !!item.trim();
  const submit = () =>
    run(async () => {
      if (!chosen) return;
      setBusy(true);
      try {
        const j = await walkIn({ shopId: m.shop.id, menuId: chosen.id, item, request });
        router.replace({ pathname: '/job/[id]', params: { id: j.id } });
      } finally {
        setBusy(false);
      }
    });

  return (
    <Screen
      onBack={() => (router.canGoBack() ? router.back() : router.replace('/'))}
      title="바로 맡기기"
      footer={
        open ? (
          <Btn label="접수한 일 보기" onPress={() => router.replace({ pathname: '/job/[id]', params: { id: open.id } })} />
        ) : (
          <Btn label={!chosen ? '작업을 골라 주세요' : !item.trim() ? `${josa(ind.itemLabel, '을', '를')} 적어 주세요` : `${chosen.name} 맡기기`} onPress={submit} disabled={!ready} busy={busy} />
        )
      }>
      <View style={s.shop}>
        <View style={s.badge}>
          <Ionicons name="qr-code-outline" size={14} color={C.accText} />
          <Text style={s.badgeT}>가게 QR로 접수</Text>
        </View>
        <Text style={s.name}>{m.shop.name}</Text>
        <Text style={s.meta} numberOfLines={1}>
          {ind.name} · {m.shop.address}
        </Text>
      </View>

      {open ? (
        <View style={s.done}>
          <Text style={s.doneT}>이미 접수했어요</Text>
          <Text style={s.small}>
            {open.service} · {open.item}
          </Text>
          <Text style={s.small}>사장님이 맡으면서 사진을 찍으면 진행 상황이 이 앱으로 와요.</Text>
        </View>
      ) : menu.length ? (
        <>
          <Text style={s.h}>작업</Text>
          <View style={{ gap: 6 }} accessibilityRole="radiogroup">
            {menu.map((x) => {
              const on = x.id === menuId;
              return (
                <Pressable key={x.id} onPress={() => setMenuId(x.id)} style={[s.menu, on && s.menuOn]} accessibilityRole="radio" accessibilityState={{ checked: on }}>
                  <View style={[s.radio, on && s.radioOn]}>{on ? <View style={s.radioDot} /> : null}</View>
                  <Text style={s.menuN} numberOfLines={1}>
                    {x.name}
                  </Text>
                  <Text style={s.menuP}>{priceText(x)}</Text>
                </Pressable>
              );
            })}
          </View>
          <Field label={`맡길 ${ind.itemLabel}`} value={item} onChangeText={setItem} placeholder={`예: ${ind.itemHint}`} maxLength={40} />
          {known.length ? (
            <View style={s.known}>
              <Text style={s.knownK}>전에 맡긴 것</Text>
              {known.map((k) => (
                <Pressable key={k} onPress={() => setItem(k)} style={[s.knownC, item === k && s.knownOn]} accessibilityRole="button" accessibilityLabel={`${k} 채우기`}>
                  <Text style={[s.knownT, item === k && { color: '#fff' }]} numberOfLines={1}>
                    {k}
                  </Text>
                </Pressable>
              ))}
            </View>
          ) : null}
          <Field label="사장님께 (선택)" value={request} onChangeText={setRequest} placeholder="예: 이미 있던 흠집이 있어요" maxLength={120} multiline />
          <View style={s.sum}>
            {chosen ? (
              <View style={s.sumRow}>
                <Text style={s.sumK}>{chosen.name}</Text>
                <Text style={s.sumV}>{priceText(chosen)}</Text>
              </View>
            ) : null}
            <Text style={s.small}>
              누르면 사장님 앱 ‘맡은 일’에 바로 떠요. 결제는 다 끝나고 앱에서 해요.
              {chosen?.from ? ` 보고 나서 금액이 ${won(chosen.price)}보다 늘 수 있어요. 늘면 먼저 동의를 받아요.` : ''}
            </Text>
            <Text style={s.small}>사장님이 맡기 전에는 맡긴 일 화면에서 취소할 수 있어요.</Text>
          </View>
        </>
      ) : (
        <Empty icon="list-outline" title="아직 가격표가 없는 가게예요" sub="사장님께 말씀해 주세요." />
      )}
    </Screen>
  );
}

const s = StyleSheet.create({
  shop: { backgroundColor: C.soft, borderRadius: 16, padding: 16, gap: 4 },
  badge: { flexDirection: 'row', alignItems: 'center', gap: 4, alignSelf: 'flex-start', backgroundColor: C.accSoft, borderRadius: 99, paddingHorizontal: 9, paddingVertical: 4, marginBottom: 4 },
  badgeT: { fontSize: 12, fontWeight: '700', color: C.accText },
  name: { fontSize: 22, fontWeight: '800', color: C.ink },
  meta: { fontSize: 13, color: C.mut },
  done: { backgroundColor: C.accSoft, borderRadius: 14, padding: 16, gap: 6 },
  doneT: { fontSize: 17, fontWeight: '800', color: C.ink },
  h: { fontSize: 16, fontWeight: '800', color: C.ink, marginTop: 6 },
  menu: { flexDirection: 'row', alignItems: 'center', gap: 10, borderWidth: 1, borderColor: C.line, borderRadius: 12, paddingHorizontal: 12, paddingVertical: 11 },
  menuOn: { borderColor: C.acc, backgroundColor: C.accSoft },
  radio: { width: 18, height: 18, borderRadius: 9, borderWidth: 2, borderColor: '#c4c6cc', alignItems: 'center', justifyContent: 'center' },
  radioOn: { borderColor: C.acc },
  radioDot: { width: 8, height: 8, borderRadius: 4, backgroundColor: C.acc },
  menuN: { flex: 1, fontSize: 14, fontWeight: '700', color: C.ink },
  menuP: { fontSize: 14, fontWeight: '800', color: C.ink },
  known: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 6, marginTop: -6 },
  knownK: { fontSize: 12, color: C.mut, marginRight: 2 },
  knownC: { maxWidth: 200, borderRadius: 99, borderWidth: 1, borderColor: C.line, paddingHorizontal: 11, paddingVertical: 6 },
  knownOn: { backgroundColor: C.ink, borderColor: C.ink },
  knownT: { fontSize: 13, color: C.ink, fontWeight: '600' },
  sum: { backgroundColor: C.soft, borderRadius: 14, padding: 14, gap: 6 },
  sumRow: { flexDirection: 'row', justifyContent: 'space-between' },
  sumK: { fontSize: 15, fontWeight: '700', color: C.ink },
  sumV: { fontSize: 15, fontWeight: '800', color: C.ink },
  small: { fontSize: 12, color: C.mut, lineHeight: 18 },
});
