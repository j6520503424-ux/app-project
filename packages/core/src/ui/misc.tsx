import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { useAuth } from '../auth/context';
import { maskKrPhone } from '../phone';
import { Btn, DemoBadge } from './parts';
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
  'owner-privacy': '개인정보 수집·이용 동의 (사장님)',
  finance: '전자금융거래 이용약관',
  marketing: '혜택·이벤트 알림 수신 동의',
};

/** 약관 보기. 원문은 법률 검토 후 웹 주소로 바꾼다. */
export function DocScreen(props: { id?: string; onClose: () => void }) {
  const title = DOCS[props.id ?? ''] ?? '약관';
  return (
    <SafeAreaView style={s.safe} edges={['top', 'bottom']}>
      <ScrollView contentContainerStyle={s.body}>
        <Text style={s.h1} accessibilityRole="header">
          {title}
        </Text>
        <View style={s.card}>
          <Text style={s.hint}>약관 원문은 법률 검토를 마친 뒤 이 자리에 연결돼요.</Text>
        </View>
        <Btn label="닫기" onPress={props.onClose} />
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
});
