import { colors as C, commas, industryOf, noteIsRequest, paidOf, totalOf, withDefaults, won, type Extra, type Job, type MarketShop } from '@matgim/core';
import { router } from 'expo-router';
import { Image, Pressable, StyleSheet, Text, View } from 'react-native';

import { useViewer } from './viewer';

/**
 * 맡긴 일을 가게와 주고받은 메시지처럼 보여 준다.
 * 사장님 앱이 남긴 진행 기록(events)과 사진을 손님 말투의 말풍선으로 바꾼다. 기록은 고칠 수 없어서 그대로 대화 내역이 된다.
 */
export type Msg =
  | { kind: 'shop'; at: string; text: string; photos?: string[] }
  | { kind: 'extra'; at: string; x: Extra }
  | { kind: 'done'; at: string; text: string; photos?: string[]; amount: number }
  | { kind: 'me'; at: string; text: string }
  | { kind: 'sys'; at: string; text: string };

export function feedOf(j: Job, m: MarketShop): Msg[] {
  const st = industryOf(m.shop.industry).stages;
  const before = j.photos.filter((p) => p.kind === 'before').map((p) => p.uri);
  const after = j.photos.filter((p) => p.kind === 'after').map((p) => p.uri);
  let nx = 0;
  const out: Msg[] = [];
  for (const e of j.events) {
    const t = e.text;
    const at = e.at;
    // '접수 기록을 손님에게 보냈어요'도 '접수'로 시작하므로 기록 보냄을 먼저 본다
    if (/기록을 손님에게 보냈어요/.test(t))
      out.push({ kind: 'shop', at, text: `맡을 때 상태를 사진 ${before.length}장으로 남겼어요.${j.note && !noteIsRequest(j) ? `\n원래 있던 것: ${j.note}` : ''}`, photos: before });
    else if (/^손님이 가게 QR로 접수/.test(t)) out.push({ kind: 'me', at, text: `가게 QR로 접수했어요 · ${j.item} · ${j.service}${j.note ? `\n${j.note}` : ''}` });
    else if (/^접수|^예약 손님 도착/.test(t)) out.push({ kind: 'shop', at, text: `${j.item} 맡았어요. ${j.service} 잘 해 드릴게요.` });
    else if (/시작 알림/.test(t)) out.push({ kind: 'shop', at, text: `${st[2]} 시작할게요.` });
    else if (/^추가 작업 동의 요청/.test(t)) {
      const x = j.extras[nx++];
      if (x) out.push({ kind: 'extra', at, x });
    } else if (/^손님이 동의했어요/.test(t)) out.push({ kind: 'me', at, text: `좋아요, 해 주세요 · ${t.replace(/^.*\) · /, '')}` });
    else if (/^손님이 거절했어요/.test(t)) out.push({ kind: 'me', at, text: `그건 안 할게요 · ${t.replace(/^손님이 거절했어요 · /, '')}` });
    else if (/완료 알림과 결제 요청/.test(t)) out.push({ kind: 'done', at, text: `${st[3]}! 결제하시면 바로 ${st[4]}하실 수 있어요.`, photos: after, amount: totalOf(j) });
    else if (/^결제 완료/.test(t)) out.push({ kind: 'me', at, text: `결제했어요 · ${won(j.payment ? paidOf(j.payment) : totalOf(j))}${j.payment?.usedPoints ? ` (포인트 ${commas(j.payment.usedPoints)}P 사용)` : ''}` });
    else if (/^완료 예정 · /.test(t)) out.push({ kind: 'shop', at, text: `${t.replace(/^완료 예정 · /, '')}쯤 다 될 것 같아요. 다 되면 바로 알려 드릴게요.` });
    else out.push({ kind: 'sys', at, text: t });
  }
  return out;
}

/** 지금 손님이 할 일이 있는 메시지가 있으면 그것, 없으면 마지막 가게 메시지 */
export function latestOf(j: Job, m: MarketShop): Msg | undefined {
  const f = feedOf(j, m);
  return f.find((x) => x.kind === 'extra' && x.x.status === 'pending') ?? (j.stage === 3 ? f.findLast((x) => x.kind === 'done') : undefined) ?? f.findLast((x) => x.kind !== 'sys');
}

export function ShopAvatar({ m, size = 36 }: { m: MarketShop; size?: number }) {
  const uri = withDefaults(m.shop.profile).coverUri;
  return (
    <View style={[s.av, { width: size, height: size, borderRadius: size / 2 }]}>
      {uri ? <Image source={{ uri }} style={s.fill} accessibilityIgnoresInvertColors /> : <Text style={s.avT}>{m.shop.name.slice(0, 1)}</Text>}
    </View>
  );
}

/** 사진 1~4장: 1장은 크게, 여러 장은 줄로. 누르면 크게 본다. */
export function Photos({ uris, max = 4, wide }: { uris: string[]; max?: number; wide?: boolean }) {
  const viewer = useViewer();
  if (!uris.length) return null;
  if (uris.length === 1)
    return (
      <Pressable onPress={() => viewer.open(uris)} accessibilityRole="button" accessibilityLabel="가게가 보낸 사진 크게 보기">
        <Image source={{ uri: uris[0] }} style={[s.one, wide && { aspectRatio: 2 }]} accessibilityIgnoresInvertColors />
        {viewer.node}
      </Pressable>
    );
  const shown = uris.slice(0, max);
  return (
    <View style={s.grid}>
      {shown.map((u, i) => (
        <Pressable key={u + i} style={s.cell} onPress={() => viewer.open(uris, i)} accessibilityRole="button" accessibilityLabel={`가게가 보낸 사진 ${i + 1} 크게 보기`}>
          <Image source={{ uri: u }} style={s.fill} accessibilityIgnoresInvertColors />
          {i === shown.length - 1 && uris.length > max ? (
            <View style={s.more}>
              <Text style={s.moreT}>+{uris.length - max}</Text>
            </View>
          ) : null}
        </Pressable>
      ))}
      {viewer.node}
    </View>
  );
}

/** 추가 작업 물어봄: 사진 · 이름 · 금액 · 답 */
export function ExtraAsk({ j, x, onNo }: { j: Job; x: Extra; onNo: () => void }) {
  const pending = x.status === 'pending';
  return (
    <View style={{ gap: 8 }}>
      <Text style={s.text}>
        {x.title} 하실래요?{x.reason ? `\n${x.reason}` : ''}
      </Text>
      <View style={s.xBox}>
        {x.photoUri ? <Image source={{ uri: x.photoUri }} style={s.xImg} accessibilityIgnoresInvertColors /> : null}
        <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
          <Text style={s.xT} numberOfLines={1}>
            {x.title}
          </Text>
          <Text style={s.xA}>+{won(x.amount)}</Text>
          {x.alt ? (
            <Text style={s.xS} numberOfLines={2}>
              안 하면: {x.alt}
            </Text>
          ) : null}
        </View>
      </View>
      {pending ? (
        <View style={s.btns}>
          <Pressable onPress={() => router.push({ pathname: '/extra/[id]', params: { id: j.id } })} style={[s.btn, s.btnOn]} accessibilityRole="button" accessibilityLabel={`${x.title} 동의하고 진행`}>
            <Text style={[s.btnT, { color: '#fff' }]}>동의하고 진행</Text>
          </Pressable>
          <Pressable onPress={onNo} style={s.btn} accessibilityRole="button" accessibilityLabel={`${x.title} 안 할게요`}>
            <Text style={[s.btnT, { color: C.accText }]}>안 할게요</Text>
          </Pressable>
        </View>
      ) : (
        <Text style={[s.xDone, x.status === 'approved' && { color: '#2b8a3e' }]}>{x.status === 'approved' ? '✓ 동의했어요' : x.status === 'withdrawn' ? '가게가 요청을 거뒀어요' : '안 하기로 했어요'}</Text>
      )}
    </View>
  );
}

export function PayBtn({ j, amount }: { j: Job; amount: number }) {
  if (j.stage !== 3) return null;
  return (
    <Pressable onPress={() => router.push({ pathname: '/pay/[id]', params: { id: j.id } })} style={s.pay} accessibilityRole="button">
      <Text style={[s.btnT, { color: '#fff' }]}>{won(amount)} 결제</Text>
    </Pressable>
  );
}

const s = StyleSheet.create({
  fill: { width: '100%', height: '100%' },
  av: { overflow: 'hidden', backgroundColor: C.accSoft, alignItems: 'center', justifyContent: 'center' },
  avT: { color: C.accText, fontWeight: '800' },
  text: { fontSize: 15, color: C.ink, lineHeight: 21 },
  one: { width: '100%', aspectRatio: 16 / 10, borderRadius: 12, backgroundColor: C.soft },
  grid: { flexDirection: 'row', gap: 4 },
  cell: { flex: 1, aspectRatio: 1, borderRadius: 8, overflow: 'hidden', backgroundColor: C.soft },
  more: { position: 'absolute', left: 0, right: 0, top: 0, bottom: 0, backgroundColor: 'rgba(0,0,0,0.45)', alignItems: 'center', justifyContent: 'center' },
  moreT: { color: '#fff', fontWeight: '800', fontSize: 16 },
  xBox: { flexDirection: 'row', alignItems: 'center', gap: 12, backgroundColor: C.accSoft, borderRadius: 12, padding: 10 },
  xImg: { width: 64, height: 64, borderRadius: 10 },
  xT: { fontSize: 14, fontWeight: '700', color: C.ink },
  xA: { fontSize: 18, fontWeight: '800', color: C.accText },
  xS: { fontSize: 12, color: C.mut },
  xDone: { fontSize: 13, fontWeight: '700', color: C.mut },
  btns: { flexDirection: 'row', gap: 8 },
  btn: { flex: 1, height: 42, borderRadius: 12, borderWidth: 1, borderColor: C.acc, backgroundColor: '#fff', alignItems: 'center', justifyContent: 'center' },
  btnOn: { backgroundColor: C.acc },
  pay: { height: 44, borderRadius: 12, backgroundColor: C.acc, alignItems: 'center', justifyContent: 'center' },
  btnT: { fontSize: 15, fontWeight: '800' },
});
