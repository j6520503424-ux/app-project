import * as WebBrowser from 'expo-web-browser';
import { useEffect, useState } from 'react';
import { Alert, Platform, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { useAuth } from '../auth/context';
import { siteDoc } from '../biz/links';
import { maskKrPhone } from '../phone';
import { Btn, Check, DemoBadge } from './parts';
import { C, R } from './theme';

const PROVIDER: Record<string, string> = { phone: '휴대폰 번호', kakao: '카카오', apple: 'Apple', demo: '시연' };

/** 로그인 뒤 첫 화면 자리. 실제 목록 화면이 들어오면 바뀐다. */
export function HomePlaceholder(props: { title: string; empty: string; hint: string }) {
  const { auth, user } = useAuth();
  return (
    <SafeAreaView style={s.safe} edges={['top', 'bottom']}>
      <ScrollView contentContainerStyle={s.body}>
        <Text style={s.h1} accessibilityRole="header">
          {props.title}
        </Text>
        {auth.demo ? <DemoBadge text="시연 모드 · 서버에 연결하기 전이에요" /> : null}
        <View style={s.empty}>
          <Text style={s.emptyT}>{props.empty}</Text>
          <Text style={s.hint}>{props.hint}</Text>
        </View>
        <View style={s.card}>
          <Text style={s.k}>로그인 정보</Text>
          <Text style={s.v}>{user?.phone ? maskKrPhone(user.phone) : '번호 없음'}</Text>
          <Text style={s.k2}>{PROVIDER[user?.provider ?? ''] ?? user?.provider}로 로그인</Text>
        </View>
        <Btn label="로그아웃" kind="line" onPress={() => auth.signOut()} />
      </ScrollView>
    </SafeAreaView>
  );
}

const DOCS: Record<string, string> = {
  terms: '맡김 이용약관',
  'owner-terms': '맡김 사장님 이용약관',
  privacy: '개인정보 수집·이용 동의',
  'privacy-policy': '개인정보 처리방침',
  refund: '취소·환불 규정',
  'owner-privacy': '개인정보 수집·이용 동의 (사장님)',
  finance: '전자금융거래 이용약관',
  marketing: '혜택·이벤트 알림 수신 동의',
  location: '위치기반서비스 이용약관',
};

/** 사이트에 올린 원문을 앱 안 브라우저로 연다 */
export const openSiteDoc = (id: string) => {
  const url = siteDoc(id);
  if (url) void WebBrowser.openBrowserAsync(url);
};

/** 약관 보기: 원문은 사이트에 있고 이 화면에서 연다. 원문이 아직 없는 문서는 안내만. */
export function DocScreen(props: { id?: string; onClose: () => void }) {
  const id = props.id ?? '';
  const title = DOCS[id] ?? '약관';
  const url = siteDoc(id);
  return (
    <SafeAreaView style={s.safe} edges={['top', 'bottom']}>
      <ScrollView contentContainerStyle={s.body}>
        <Text style={s.h1} accessibilityRole="header">
          {title}
        </Text>
        <View style={s.card}>
          <Text style={s.hint}>{url ? '전문은 맡김 사이트에서 볼 수 있어요.' : '전문은 정식 서비스 시작 전에 이 자리에 연결돼요.'}</Text>
        </View>
        {url ? <Btn label="전문 보기" onPress={() => openSiteDoc(id)} /> : null}
        <Btn label="닫기" kind={url ? 'line' : 'primary'} onPress={props.onClose} />
      </ScrollView>
    </SafeAreaView>
  );
}

const LOSE: Record<'customer' | 'owner', string[]> = {
  customer: [
    '남은 포인트가 모두 사라지고 되돌릴 수 없어요.',
    '내가 쓴 후기와 후기 사진이 지워져요.',
    '친구 초대 코드와 초대 기록이 지워져요.',
    '결제된 거래 기록(맡긴 일·결제·환불)은 전자상거래법에 따라 5년 동안 따로 보관한 뒤 지워요.',
    '같은 번호로 다시 가입할 수 있지만, 지난 기록과 포인트는 돌아오지 않아요.',
  ],
  owner: [
    '가게가 손님 검색과 예약에서 빠지고, 새 예약을 받지 않아요.',
    '정산 계좌, 통장 사본, 가게 사진, 손님 메모가 지워져요.',
    '결제·정산 기록은 전자상거래법과 세금 신고를 위해 5년 동안 따로 보관한 뒤 지워요.',
    '손님이 맡김에서 보던 지난 맡긴 일 기록은 손님 쪽에 남아요.',
    '같은 번호로 다시 가입할 수 있지만, 가게와 지난 기록은 돌아오지 않아요.',
  ],
};

function ask(title: string, msg: string, ok: string): Promise<boolean> {
  if (Platform.OS === 'web') return Promise.resolve(globalThis.confirm?.(`${title}\n${msg}`) ?? true);
  return new Promise((res) =>
    Alert.alert(title, msg, [
      { text: '아니요', style: 'cancel', onPress: () => res(false) },
      { text: ok, style: 'destructive', onPress: () => res(true) },
    ]),
  );
}

/** 회원 탈퇴. 탈퇴할 수 없는 이유(남은 예약·진행 중인 일·환불·정산)가 있으면 먼저 알려 준다. */
export function DeleteAccountScreen(props: { onClose: () => void }) {
  const { auth, role } = useAuth();
  const [block, setBlock] = useState<string | null | undefined>(undefined);
  const [ok, setOk] = useState(false);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  useEffect(() => {
    let live = true;
    void auth.deleteBlock().then((b) => live && setBlock(b));
    return () => {
      live = false;
    };
  }, [auth]);

  const go = async () => {
    if (!(await ask('정말 탈퇴할까요?', '탈퇴하면 되돌릴 수 없어요.', '탈퇴하기'))) return;
    setBusy(true);
    setErr('');
    const r = await auth.deleteAccount();
    setBusy(false);
    // 성공하면 로그아웃되어 로그인 화면으로 돌아간다
    if (!r.ok) setErr(r.message);
  };

  return (
    <SafeAreaView style={s.safe} edges={['top', 'bottom']}>
      <ScrollView contentContainerStyle={s.body}>
        <Pressable onPress={props.onClose} accessibilityRole="button" accessibilityLabel="뒤로" style={{ alignSelf: 'flex-start', paddingVertical: 6 }}>
          <Text style={s.back}>‹ 뒤로</Text>
        </Pressable>
        <Text style={s.h1} accessibilityRole="header">
          회원 탈퇴
        </Text>
        <View style={s.card}>
          <Text style={[s.v, { fontSize: 16, marginBottom: 6 }]}>탈퇴하면 이렇게 돼요</Text>
          {LOSE[role].map((t) => (
            <Text key={t} style={s.li}>
              · {t}
            </Text>
          ))}
        </View>
        {block === undefined ? (
          <Text style={s.hint}>탈퇴할 수 있는지 확인하고 있어요…</Text>
        ) : block ? (
          <View style={[s.card, s.warn]}>
            <Text style={s.warnT}>{block}</Text>
          </View>
        ) : (
          <Check on={ok} label="위 내용을 확인했고, 탈퇴할게요" onToggle={() => setOk(!ok)} />
        )}
        {err ? <Text style={s.err}>{err}</Text> : null}
        <Btn label="탈퇴하기" kind="line" disabled={!ok || !!block || block === undefined} busy={busy} onPress={go} />
        <Btn label="계속 쓸게요" onPress={props.onClose} />
      </ScrollView>
    </SafeAreaView>
  );
}

const s = StyleSheet.create({
  safe: { flex: 1, backgroundColor: C.bg },
  body: { padding: 24, gap: 14 },
  h1: { fontSize: 26, fontWeight: '800', color: C.ink, letterSpacing: -0.6, marginTop: 8 },
  empty: { borderRadius: R.card, backgroundColor: C.soft, padding: 22, gap: 6, marginTop: 6 },
  emptyT: { fontSize: 17, fontWeight: '700', color: C.ink },
  hint: { fontSize: 15, lineHeight: 22, color: C.mut },
  card: { borderRadius: R.card, borderWidth: 1, borderColor: C.line, padding: 18, gap: 4 },
  k: { fontSize: 13, color: C.mut },
  v: { fontSize: 18, fontWeight: '700', color: C.ink },
  k2: { fontSize: 14, color: C.mut },
  li: { fontSize: 14.5, lineHeight: 22, color: C.ink },
  back: { fontSize: 15, color: C.mut, fontWeight: '600' },
  warn: { borderColor: '#ffd8a8', backgroundColor: '#fff9db' },
  warnT: { fontSize: 15, lineHeight: 22, color: C.ink, fontWeight: '600' },
  err: { fontSize: 14, color: C.danger },
});
