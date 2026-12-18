import Ionicons from '@expo/vector-icons/Ionicons';
import { Btn, colors as C, Field, maskKrPhone, pendingExtra, Screen, totalOf, useAuth, useMarket, won } from '@matgim/core';
import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Image, StyleSheet, Text, View } from 'react-native';

import { run, toast } from '@/features/notify';
import { Empty } from '@/features/parts';

/** 추가 작업 동의: 사진 · 이유 · 안 하면 어떻게 되는지 · 바뀌는 금액 → 문자 인증 후 동의 */
export default function ExtraConsent() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { jobs, shopOf, answerExtra, me } = useMarket();
  const { auth } = useAuth();
  const [step, setStep] = useState<'ask' | 'code'>('ask');
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);
  const j = jobs.find((x) => x.id === id);
  const x = j ? pendingExtra(j) : undefined;
  const m = shopOf(j?.shopId);
  if (!j || !x || !m)
    return (
      <Screen onBack={() => router.back()} title="추가 작업">
        <Empty icon="checkmark-circle-outline" title="답할 추가 작업이 없어요" sub="이미 답했거나 사장님이 거둬들였어요." />
      </Screen>
    );
  const now = totalOf(j);
  const answer = (ok: boolean) =>
    run(async () => {
      setBusy(true);
      try {
        await answerExtra(j.id, x.id, ok);
        toast(ok ? '동의했어요' : '안 하기로 했어요', ok ? `${m.shop.name}에 바로 알렸어요. 합계 ${won(now + x.amount)}` : `사장님께 알렸어요. ${x.alt || '추가 작업 없이 진행해요.'}`);
        router.back();
      } finally {
        setBusy(false);
      }
    });

  // 동의는 본인 문자 인증을 거친다 (시연 모드는 아무 6자리). 인증되면 서버가 동의 기록을 남긴다.
  const toCode = () =>
    run(async () => {
      if (!auth.demo) {
        setBusy(true);
        try {
          const r = await auth.sendCode(me);
          if (!r.ok) throw new Error(r.message);
        } finally {
          setBusy(false);
        }
      }
      setCode('');
      setStep('code');
    });
  const confirm = () =>
    run(async () => {
      if (!auth.demo) {
        setBusy(true);
        try {
          const r = await auth.verifyCode(me, code, {});
          if (!r.ok) throw new Error(r.message);
        } finally {
          setBusy(false);
        }
      }
      answer(true);
    });

  return (
    <Screen
      onBack={() => (step === 'code' ? setStep('ask') : router.back())}
      title={m.shop.name}
      footer={
        step === 'ask' ? (
          <View style={{ gap: 8 }}>
            <Btn label="동의하고 진행" onPress={toCode} busy={busy} />
            <Btn label="안 할게요" kind="line" onPress={() => answer(false)} busy={busy} />
          </View>
        ) : (
          <Btn label={`인증하고 +${won(x.amount)} 동의`} onPress={() => (code.length === 6 ? confirm() : toast('문자로 받은 6자리를 넣어 주세요', undefined, 'info'))} busy={busy} disabled={code.length !== 6} />
        )
      }>
      {step === 'ask' ? (
        <>
          <Text style={s.h} accessibilityRole="header">
            사장님이 추가 작업을 물어봤어요
          </Text>
          {x.photoUri ? <Image source={{ uri: x.photoUri }} style={s.img} accessibilityLabel="추가 작업이 필요한 부분 사진" /> : null}
          <View style={s.titleRow}>
            <Text style={s.title}>{x.title}</Text>
            <Text style={s.amt}>+{won(x.amount)}</Text>
          </View>
          <Text style={s.reason}>{x.reason}</Text>
          <View style={s.alt}>
            <Text style={s.altK}>안 하면</Text>
            <Text style={s.altV}>{x.alt || '추가 작업 없이 원래 맡긴 대로 진행해요'}</Text>
          </View>
          <View style={s.sum}>
            <Row k="맡긴 금액" v={won(now)} />
            <Row k="추가" v={`+${won(x.amount)}`} />
            <View style={s.line} />
            <Row k="동의하면 합계" v={won(now + x.amount)} big />
          </View>
          <View style={s.info}>
            <Ionicons name="shield-checkmark-outline" size={16} color={C.mut} />
            <Text style={s.infoT}>동의하면 문자 인증 후 작업을 시작해요. 동의 없이는 금액이 바뀌지 않아요.</Text>
          </View>
        </>
      ) : (
        <>
          <Text style={s.h} accessibilityRole="header">
            문자로 받은 인증번호를 넣어 주세요
          </Text>
          <Text style={s.reason}>
            {maskKrPhone(me)}로 보냈어요. 인증하면 “{x.title} +{won(x.amount)}”에 동의한 기록이 시각과 함께 남아요.
          </Text>
          <Field label="인증번호 6자리" value={code} onChangeText={(v) => setCode(v.replace(/\D/g, '').slice(0, 6))} keyboardType="number-pad" maxLength={6} big autoFocus hint={auth.demo ? '시연 모드: 아무 6자리나 돼요 (예: 123456)' : undefined} />
        </>
      )}
    </Screen>
  );
}

function Row({ k, v, big }: { k: string; v: string; big?: boolean }) {
  return (
    <View style={s.row}>
      <Text style={[s.rk, big && s.rkB]}>{k}</Text>
      <Text style={[s.rv, big && s.rvB]}>{v}</Text>
    </View>
  );
}

const s = StyleSheet.create({
  h: { fontSize: 24, fontWeight: '800', color: C.ink, letterSpacing: -0.5 },
  img: { width: '100%', aspectRatio: 4 / 3, borderRadius: 16, backgroundColor: C.soft },
  titleRow: { flexDirection: 'row', alignItems: 'baseline', gap: 10, flexWrap: 'wrap' },
  title: { fontSize: 22, fontWeight: '800', color: C.ink },
  amt: { fontSize: 22, fontWeight: '800', color: C.accText },
  reason: { fontSize: 15, color: C.ink, lineHeight: 22 },
  alt: { flexDirection: 'row', gap: 8, backgroundColor: C.soft, borderRadius: 12, padding: 12 },
  altK: { fontSize: 14, fontWeight: '800', color: C.ink },
  altV: { flex: 1, fontSize: 14, color: C.ink },
  sum: { borderWidth: 1, borderColor: C.line, borderRadius: 16, padding: 14, gap: 6 },
  row: { flexDirection: 'row', justifyContent: 'space-between' },
  rk: { fontSize: 15, color: C.mut },
  rv: { fontSize: 15, color: C.ink, fontWeight: '600' },
  rkB: { fontSize: 17, fontWeight: '800', color: C.ink },
  rvB: { fontSize: 20, fontWeight: '800', color: C.accText },
  line: { height: 1, backgroundColor: C.line, marginVertical: 2 },
  info: { flexDirection: 'row', gap: 6, alignItems: 'flex-start' },
  infoT: { flex: 1, fontSize: 13, color: C.mut, lineHeight: 19 },
});
