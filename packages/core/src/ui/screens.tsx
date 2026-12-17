import * as AppleAuthentication from 'expo-apple-authentication';
import { useEffect, useRef, useState } from 'react';
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View, type TextInputInstance } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { useAuth } from '../auth/context';
import { DEMO_CODE } from '../auth/demo';
import { requiredDone, type ConsentKey } from '../consent';
import { digitsOnly, formatKrPhone, isKrMobile, maskKrPhone } from '../phone';
import { Btn, Check, DemoBadge } from './parts';
import { C, R } from './theme';

export type WelcomeCopy = { brand: string; headline: string; sub: string; points: string[]; kakaoFirst: boolean };

export const CUSTOMER_COPY: WelcomeCopy = {
  brand: '맡김',
  headline: '맡긴 일,\n끝까지 보여드려요',
  sub: '진행 사진, 추가금 동의, 완료 알림을 한 앱에서 받아요.',
  points: ['맡길 때와 찾을 때 사진이 남아요', '추가 요금은 내가 동의해야만 붙어요', '동의서가 자동으로 보관돼요'],
  kakaoFirst: true,
};

export const OWNER_COPY: WelcomeCopy = {
  brand: '맡김 사장님',
  headline: '추가금 다툼 없이,\n정산까지 한 번에',
  sub: '입실 사진, 추가 작업 동의, 완료 알림, 정산을 앱 하나로 해요.',
  points: ['입점비·월 사용료 없어요', '수수료는 카드 수수료까지 포함해 5%, 단골이 늘면 4%까지', '손님 동의 기록이 증거로 남아요'],
  kakaoFirst: false,
};

function Logo({ brand }: { brand: string }) {
  return (
    <View style={st.logoRow} accessibilityRole="header">
      <View style={st.logoBox}>
        <Text style={st.logoTick}>✓</Text>
      </View>
      <Text style={st.logoText}>{brand}</Text>
    </View>
  );
}

function KakaoMark() {
  return (
    <View style={st.kmark} accessibilityElementsHidden importantForAccessibility="no">
      <View style={st.kbubble} />
      <View style={st.ktail} />
    </View>
  );
}

/** 첫 화면: 카카오 / 애플 / 휴대폰 번호로 시작. */
export function WelcomeScreen(props: { copy: WelcomeCopy; onPhone: () => void; onDone: () => void }) {
  const { auth, setFlow } = useAuth();
  const [busy, setBusy] = useState<'' | 'kakao' | 'apple'>('');
  const [err, setErr] = useState('');
  const [apple, setApple] = useState(false);
  useEffect(() => {
    if (Platform.OS === 'ios') AppleAuthentication.isAvailableAsync().then(setApple).catch(() => setApple(false));
  }, []);
  const kakao = async () => {
    setErr('');
    setBusy('kakao');
    const r = await auth.signInWithKakao();
    setBusy('');
    if (!r.ok) return setErr(r.message);
    setFlow({ mode: 'link' });
    props.onDone();
  };
  const appleIn = async () => {
    setErr('');
    try {
      setBusy('apple');
      const cr = await AppleAuthentication.signInAsync({ requestedScopes: [AppleAuthentication.AppleAuthenticationScope.FULL_NAME] });
      if (!cr.identityToken) throw new Error('no token');
      const r = await auth.signInWithApple(cr.identityToken);
      if (!r.ok) return setErr(r.message);
      setFlow({ mode: 'link' });
      props.onDone();
    } catch (e) {
      const code = (e as { code?: string }).code;
      if (code !== 'ERR_REQUEST_CANCELED') setErr('애플 로그인에 실패했어요.');
    } finally {
      setBusy('');
    }
  };
  const phone = <Btn key="p" label="휴대폰 번호로 시작하기" kind={props.copy.kakaoFirst ? 'line' : 'primary'} onPress={() => { setFlow({ mode: 'signin' }); props.onPhone(); }} />;
  const kk = <Btn key="k" label="카카오로 시작하기" kind="kakao" icon={<KakaoMark />} busy={busy === 'kakao'} onPress={kakao} />;
  return (
    <SafeAreaView style={st.safe}>
      <ScrollView contentContainerStyle={st.welcome}>
        <Logo brand={props.copy.brand} />
        <Text style={st.h1}>{props.copy.headline}</Text>
        <Text style={st.sub}>{props.copy.sub}</Text>
        <View style={st.points}>
          {props.copy.points.map((p) => (
            <View key={p} style={st.point}>
              <View style={st.dot} />
              <Text style={st.pointT}>{p}</Text>
            </View>
          ))}
        </View>
        {auth.demo ? <DemoBadge text="시연 모드 · 서버에 연결하기 전이에요" /> : null}
      </ScrollView>
      <View style={st.foot}>
        {err ? <Text style={st.err} accessibilityLiveRegion="polite">{err}</Text> : null}
        {props.copy.kakaoFirst ? [kk, phone] : [phone, kk]}
        {apple ? (
          <AppleAuthentication.AppleAuthenticationButton
            buttonType={AppleAuthentication.AppleAuthenticationButtonType.CONTINUE}
            buttonStyle={AppleAuthentication.AppleAuthenticationButtonStyle.BLACK}
            cornerRadius={R.btn}
            style={st.apple}
            onPress={appleIn}
          />
        ) : null}
        <Text style={st.fine}>처음이면 가입, 이미 계정이 있으면 바로 로그인돼요.</Text>
      </View>
    </SafeAreaView>
  );
}

/** 휴대폰 번호 + 약관 동의. 카카오·애플로 들어온 사람은 여기서 알림 받을 번호를 붙인다. */
export function PhoneScreen(props: { onCode: () => void; onOpenDoc?: (doc: string) => void; onBack?: () => void }) {
  const { auth, flow, setFlow, consentItems } = useAuth();
  const [phone, setPhone] = useState(flow.phone);
  const [c, setC] = useState(flow.consents);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const all = consentItems.every((i) => c[i.key]);
  const valid = isKrMobile(phone);
  const ok = valid && requiredDone(consentItems, c);
  const toggle = (k: ConsentKey) => setC((p) => ({ ...p, [k]: !p[k] }));
  const toggleAll = () => setC(Object.fromEntries(consentItems.map((i) => [i.key, !all])));
  const send = async () => {
    setErr('');
    setBusy(true);
    const r = await auth.sendCode(phone, flow.mode);
    setBusy(false);
    if (!r.ok) return setErr(r.message);
    setFlow({ phone: digitsOnly(phone), consents: c });
    props.onCode();
  };
  const link = flow.mode === 'link';
  return (
    <SafeAreaView style={st.safe}>
      <KeyboardAvoidingView style={st.flex} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <ScrollView contentContainerStyle={st.body} keyboardShouldPersistTaps="handled">
          {props.onBack ? <Back onPress={props.onBack} /> : null}
          <Text style={st.h2}>{link ? '알림 받을 휴대폰 번호를\n확인할게요' : '휴대폰 번호를\n알려 주세요'}</Text>
          <Text style={st.sub}>진행 알림과 추가금 동의 요청을 이 번호로 보내요.</Text>
          <Text style={st.label} nativeID="phoneLabel">휴대폰 번호</Text>
          <TextInput
            accessibilityLabelledBy="phoneLabel"
            accessibilityLabel="휴대폰 번호"
            value={formatKrPhone(phone)}
            onChangeText={(t) => setPhone(digitsOnly(t))}
            placeholder="010-0000-0000"
            placeholderTextColor="#a0a3aa"
            keyboardType="phone-pad"
            textContentType="telephoneNumber"
            autoComplete="tel"
            maxLength={13}
            autoFocus
            style={[st.input, phone.length >= 10 && !valid && st.inputErr]}
          />
          {phone.length >= 10 && !valid ? <Text style={st.err}>010으로 시작하는 휴대폰 번호를 넣어 주세요.</Text> : null}
          <View style={st.consent}>
            <Check on={all} label="모두 동의해요" strong onToggle={toggleAll} />
            <View style={st.hr} />
            {consentItems.map((i) => (
              <Check
                key={i.key}
                on={!!c[i.key]}
                tag={i.required ? '필수' : '선택'}
                label={i.label}
                onToggle={() => toggle(i.key)}
                onOpen={i.doc && props.onOpenDoc ? () => props.onOpenDoc?.(i.doc!) : undefined}
              />
            ))}
          </View>
        </ScrollView>
        <View style={st.foot}>
          {err ? <Text style={st.err} accessibilityLiveRegion="polite">{err}</Text> : null}
          <Btn label="인증번호 받기" disabled={!ok} busy={busy} onPress={send} />
          {!requiredDone(consentItems, c) && valid ? <Text style={st.fine}>필수 항목에 동의해야 다음으로 넘어가요.</Text> : null}
        </View>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const LIMIT = 180;

/** 문자로 받은 6자리 입력. 6자리가 차면 바로 확인한다. */
export function CodeScreen(props: { onDone: () => void; onBack?: () => void }) {
  const { auth, flow } = useAuth();
  const [code, setCode] = useState('');
  const [left, setLeft] = useState(LIMIT);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const [note, setNote] = useState('');
  const ref = useRef<TextInputInstance>(null);
  useEffect(() => {
    const t = setInterval(() => setLeft((s) => Math.max(0, s - 1)), 1000);
    return () => clearInterval(t);
  }, []);
  const verify = async (v: string) => {
    if (left === 0) return setErr('인증번호 시간이 지났어요. 다시 받아 주세요.');
    setErr('');
    setBusy(true);
    const r = await auth.verifyCode(flow.phone, v, flow.consents, flow.mode);
    setBusy(false);
    if (!r.ok) {
      setErr(r.message);
      setCode('');
      ref.current?.focus();
      return;
    }
    props.onDone();
  };
  const onChange = (t: string) => {
    const v = digitsOnly(t).slice(0, 6);
    setCode(v);
    if (v.length === 6) verify(v);
  };
  const resend = async () => {
    setErr('');
    setNote('');
    const r = await auth.sendCode(flow.phone, flow.mode);
    if (!r.ok) return setErr(r.message);
    setLeft(LIMIT);
    setCode('');
    setNote('인증번호를 다시 보냈어요.');
  };
  const mm = `${Math.floor(left / 60)}:${String(left % 60).padStart(2, '0')}`;
  return (
    <SafeAreaView style={st.safe}>
      <KeyboardAvoidingView style={st.flex} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <ScrollView contentContainerStyle={st.body} keyboardShouldPersistTaps="handled">
          {props.onBack ? <Back onPress={props.onBack} /> : null}
          <Text style={st.h2}>인증번호 6자리를{'\n'}입력해 주세요</Text>
          <Text style={st.sub}>{maskKrPhone(flow.phone)}로 보냈어요.</Text>
          {auth.demo ? <DemoBadge text={`시연 모드 · 인증번호 ${DEMO_CODE}`} /> : null}
          <Pressable onPress={() => ref.current?.focus()} style={st.cells} accessibilityLabel={`인증번호 입력, ${code.length}자리 입력됨`}>
            {Array.from({ length: 6 }, (_, i) => (
              <View key={i} style={[st.cell, i === code.length && st.cellNow, !!err && st.inputErr]}>
                <Text style={st.cellT}>{code[i] ?? ''}</Text>
              </View>
            ))}
            <TextInput
              ref={ref}
              value={code}
              onChangeText={onChange}
              keyboardType="number-pad"
              textContentType="oneTimeCode"
              autoComplete="sms-otp"
              maxLength={6}
              autoFocus
              accessibilityLabel="인증번호"
              style={st.hidden}
            />
          </Pressable>
          <View style={st.timerRow}>
            <Text style={[st.timer, left < 30 && st.timerLow]}>남은 시간 {mm}</Text>
            <Pressable onPress={resend} disabled={LIMIT - left < 30} hitSlop={10} accessibilityRole="button">
              <Text style={[st.resend, LIMIT - left < 30 && st.resendOff]}>인증번호 다시 받기</Text>
            </Pressable>
          </View>
          {err ? <Text style={st.err} accessibilityLiveRegion="polite">{err}</Text> : null}
          {note ? <Text style={st.fine}>{note}</Text> : null}
          <Text style={[st.fine, st.mt]}>문자가 안 오면 스팸 문자함을 확인하거나 30초 뒤 다시 받아 주세요.</Text>
        </ScrollView>
        <View style={st.foot}>
          <Btn label="확인" disabled={code.length < 6} busy={busy} onPress={() => verify(code)} />
        </View>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

function Back({ onPress }: { onPress: () => void }) {
  return (
    <Pressable onPress={onPress} accessibilityRole="button" accessibilityLabel="뒤로" hitSlop={10} style={st.back}>
      <Text style={st.backT}>‹</Text>
    </Pressable>
  );
}

const st = StyleSheet.create({
  safe: { flex: 1, backgroundColor: C.bg },
  flex: { flex: 1 },
  welcome: { flexGrow: 1, padding: 24, paddingTop: 48, gap: 14 },
  body: { flexGrow: 1, padding: 24, paddingTop: 12, gap: 10 },
  logoRow: { flexDirection: 'row', alignItems: 'center', gap: 10, marginBottom: 18 },
  logoBox: { width: 40, height: 40, borderRadius: 12, backgroundColor: C.acc, alignItems: 'center', justifyContent: 'center' },
  logoTick: { color: '#fff', fontSize: 22, fontWeight: '900', lineHeight: 26 },
  logoText: { fontSize: 24, fontWeight: '800', color: C.ink, letterSpacing: -0.5 },
  h1: { fontSize: 32, lineHeight: 42, fontWeight: '800', color: C.ink, letterSpacing: -0.8 },
  h2: { fontSize: 26, lineHeight: 35, fontWeight: '800', color: C.ink, letterSpacing: -0.6, marginTop: 8 },
  sub: { fontSize: 16, lineHeight: 24, color: C.mut },
  points: { marginTop: 18, gap: 12, backgroundColor: C.soft, borderRadius: R.card, padding: 18 },
  point: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  dot: { width: 8, height: 8, borderRadius: 4, backgroundColor: C.acc },
  pointT: { flex: 1, fontSize: 15, color: C.ink, lineHeight: 21 },
  foot: { paddingHorizontal: 24, paddingTop: 10, paddingBottom: 16, gap: 10, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: C.line, backgroundColor: C.bg },
  apple: { height: 54, width: '100%' },
  fine: { fontSize: 13, color: C.mut, textAlign: 'center', lineHeight: 19 },
  mt: { marginTop: 18 },
  err: { fontSize: 14, color: C.danger, lineHeight: 20 },
  label: { fontSize: 14, color: C.mut, marginTop: 18 },
  input: { height: 58, borderRadius: R.btn, borderWidth: 1.5, borderColor: C.line, paddingHorizontal: 16, fontSize: 22, fontWeight: '700', color: C.ink, letterSpacing: 1 },
  inputErr: { borderColor: C.danger },
  consent: { marginTop: 20, borderWidth: 1, borderColor: C.line, borderRadius: R.card, paddingHorizontal: 14, paddingVertical: 6 },
  hr: { height: StyleSheet.hairlineWidth, backgroundColor: C.line, marginVertical: 4 },
  cells: { flexDirection: 'row', gap: 8, marginTop: 22, position: 'relative' },
  cell: { flex: 1, height: 60, borderRadius: 12, borderWidth: 1.5, borderColor: C.line, alignItems: 'center', justifyContent: 'center', backgroundColor: C.soft },
  cellNow: { borderColor: C.accText, backgroundColor: C.bg },
  cellT: { fontSize: 26, fontWeight: '800', color: C.ink },
  hidden: { position: 'absolute', opacity: 0, width: '100%', height: '100%' },
  timerRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginTop: 12, minHeight: 44 },
  timer: { fontSize: 15, color: C.mut, fontVariant: ['tabular-nums'] },
  timerLow: { color: C.danger, fontWeight: '700' },
  resend: { fontSize: 15, color: C.ink, fontWeight: '700', textDecorationLine: 'underline' },
  resendOff: { color: '#b0b3b9' },
  back: { width: 44, height: 44, justifyContent: 'center', marginLeft: -8 },
  backT: { fontSize: 34, color: C.ink, lineHeight: 38 },
  kmark: { width: 20, height: 18, alignItems: 'center' },
  kbubble: { width: 20, height: 15, borderRadius: 10, backgroundColor: '#000' },
  ktail: { width: 0, height: 0, borderLeftWidth: 4, borderRightWidth: 2, borderTopWidth: 5, borderLeftColor: 'transparent', borderRightColor: 'transparent', borderTopColor: '#000', marginTop: -2, marginLeft: -6 },
});
