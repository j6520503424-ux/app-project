import Ionicons from '@expo/vector-icons/Ionicons';
import { Btn, colors as C, commas, DemoBadge, INVITE_RULES, inviteMessage, POINT_RULES, Screen, useAuth, useMarket } from '@matgim/core';
import { router } from 'expo-router';
import { useState } from 'react';
import { Platform, Pressable, Share, StyleSheet, Text, TextInput, View } from 'react-native';

import { notify, run, toast } from '@/features/notify';

const md = (iso: string) => new Date(iso).toLocaleDateString('ko-KR', { month: 'long', day: 'numeric' });
const plus7 = (iso: string) => new Date(new Date(iso).getTime() + POINT_RULES.vestDays * 86400000).toISOString();

/** 보내기: 휴대폰 공유 창. 안 되면 복사, 그것도 안 되면 글을 보여 준다. */
async function send(message: string) {
  try {
    await Share.share({ message });
    return;
  } catch {
    // 웹 일부는 공유 창이 없다
  }
  if (await copy(message)) toast('초대 메시지를 복사했어요', '카카오톡이나 문자에 붙여 넣어 보내 주세요.');
  else notify('이렇게 보내 보세요', message);
}

async function copy(text: string) {
  try {
    if (Platform.OS === 'web' && globalThis.navigator?.clipboard) {
      await globalThis.navigator.clipboard.writeText(text);
      return true;
    }
  } catch {
    // 권한이 없으면 아래로
  }
  return false;
}

/** 친구 초대: 내 코드 보내기 · 초대한 친구 · 받은 코드 넣기 */
export default function InvitePage() {
  const { inviteCode, invites, invitedBy, inviteBlock, enterInvite, demo } = useMarket();
  const { auth } = useAuth();
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);
  const paid = invites.filter((x) => x.paidAt);
  const nowIso = new Date().toISOString();
  const got = paid.filter((x) => !x.capped && x.paidAt && plus7(x.paidAt) <= nowIso).length * INVITE_RULES.reward;
  const coming = paid.filter((x) => !x.capped && x.paidAt && plus7(x.paidAt) > nowIso).length * INVITE_RULES.reward;
  const R = commas(INVITE_RULES.reward);

  const submit = () =>
    run(async () => {
      setBusy(true);
      try {
        await enterInvite(code);
        setCode('');
        toast('초대 코드를 넣었어요', `첫 결제(${commas(INVITE_RULES.minPay)}원 이상)를 하면 ${commas(INVITE_RULES.friendReward)}P를 드려요.`);
      } finally {
        setBusy(false);
      }
    });

  return (
    <Screen onBack={() => router.back()} title="친구 초대">
      <View style={s.hero}>
        <Ionicons name="gift" size={28} color="#fff" />
        <Text style={s.heroT}>친구를 초대하면{'\n'}둘 다 {R}P</Text>
        <Text style={s.heroS}>
          친구가 맡김으로 첫 결제({commas(INVITE_RULES.minPay)}원 이상)를 하면, {POINT_RULES.vestDays}일 뒤 친구와 나에게 {R}P씩 들어와요.
        </Text>
      </View>

      <View style={s.codeBox}>
        <Text style={s.codeK}>내 초대 코드</Text>
        <Text style={s.code} selectable accessibilityLabel={`내 초대 코드 ${inviteCode.split('').join(' ')}`}>
          {inviteCode}
        </Text>
        <View style={s.codeBtns}>
          <View style={{ flex: 1 }}>
            <Btn label="초대 메시지 보내기" onPress={() => send(inviteMessage(inviteCode))} />
          </View>
          <Pressable
            onPress={async () => toast((await copy(inviteCode)) ? '코드를 복사했어요' : `코드는 ${inviteCode} 예요`)}
            style={s.copy}
            accessibilityRole="button"
            accessibilityLabel="초대 코드 복사"
          >
            <Ionicons name="copy-outline" size={18} color={C.ink} />
            <Text style={s.copyT}>복사</Text>
          </Pressable>
        </View>
      </View>

      <View style={s.steps}>
        <Step n={1} text="초대 메시지를 카카오톡·문자로 보내요" />
        <Step n={2} text="친구가 맡김에 가입하면서 내 코드를 넣어요" />
        <Step n={3} text={`친구가 첫 결제를 하면 ${POINT_RULES.vestDays}일 뒤 둘 다 ${R}P`} />
      </View>

      <View style={s.head}>
        <Text style={s.sec}>초대한 친구 {invites.length}명</Text>
        <Text style={s.secS}>
          받은 포인트 {commas(got)}P{coming ? ` · 들어올 ${commas(coming)}P` : ''}
        </Text>
      </View>
      {invites.length === 0 ? (
        <Text style={s.empty}>아직 초대한 친구가 없어요. 단골 가게를 같이 쓰는 가족·친구에게 먼저 보내 보세요.</Text>
      ) : (
        <View style={s.box}>
          {invites.map((f, i) => {
            const wait = f.paidAt && plus7(f.paidAt) > nowIso;
            return (
              <View key={f.phone + f.joinedAt} style={[s.row, i > 0 && s.rowLine]}>
                <View style={s.av}>
                  <Ionicons name="person" size={16} color={C.accText} />
                </View>
                <View style={{ flex: 1, gap: 2 }}>
                  <Text style={s.ph}>{f.phone}</Text>
                  <Text style={s.meta}>
                    {md(f.joinedAt)} 가입{f.paidAt ? ` · ${md(f.paidAt)} 첫 결제` : ' · 첫 결제 기다리는 중'}
                  </Text>
                </View>
                {f.paidAt ? (
                  f.capped ? (
                    <Text style={s.off}>이번 달 한도</Text>
                  ) : (
                    <View style={{ alignItems: 'flex-end' }}>
                      <Text style={[s.pt, wait && { color: C.mut }]}>+{R}P</Text>
                      {wait ? <Text style={s.when}>{md(plus7(f.paidAt))}에 들어와요</Text> : null}
                    </View>
                  )
                ) : (
                  <Text style={s.off}>가입함</Text>
                )}
              </View>
            );
          })}
        </View>
      )}

      <View style={s.enter}>
        <Text style={s.sec}>초대받은 코드가 있나요?</Text>
        {invitedBy ? (
          <Text style={s.meta}>
            {invitedBy.code} 코드를 넣었어요. 첫 결제({commas(INVITE_RULES.minPay)}원 이상)를 하면 {commas(INVITE_RULES.friendReward)}P를 드려요.
          </Text>
        ) : inviteBlock ? (
          <Text style={s.meta}>{inviteBlock}</Text>
        ) : (
          <>
            <View style={s.inRow}>
              <TextInput
                value={code}
                onChangeText={(v) => setCode(v.toUpperCase().slice(0, 8))}
                placeholder="영문·숫자 6자리"
                placeholderTextColor="#b4b6bc"
                autoCapitalize="characters"
                autoCorrect={false}
                style={s.input}
                accessibilityLabel="초대 코드 입력"
              />
              <Pressable onPress={submit} disabled={busy || code.trim().length < 6} style={[s.ok, (busy || code.trim().length < 6) && { opacity: 0.4 }]} accessibilityRole="button">
                <Text style={s.okT}>넣기</Text>
              </Pressable>
            </View>
            <Text style={s.meta}>가입하고 {INVITE_RULES.enterDays}일 안, 첫 결제 전에만 넣을 수 있어요.</Text>
          </>
        )}
      </View>

      <View style={s.rules}>
        <Text style={s.ruleH}>꼭 알아 두세요</Text>
        <Rule text={`친구의 첫 결제가 ${commas(INVITE_RULES.minPay)}원 이상일 때만 포인트를 드려요.`} />
        <Rule text={`초대해서 받는 포인트는 한 달에 ${INVITE_RULES.monthlyMax}명까지예요. 친구는 그래도 받아요.`} />
        <Rule text={`포인트는 결제 ${POINT_RULES.vestDays}일 뒤 들어오고, 그 전에 결제를 취소하면 주지 않아요.`} />
        <Rule text="내 번호로 다시 가입하거나 같은 사람이 여러 번호로 가입하면 포인트를 거둬 가요." />
      </View>

      {auth.demo ? (
        <View style={s.demo}>
          <DemoBadge text="시연 · 친구 쪽에서 일어나는 일" />
          <Btn label="친구가 내 코드로 가입함" kind="line" onPress={() => run(() => demo.friendJoins())} />
          <Btn label="가입한 친구가 첫 결제함" kind="line" onPress={() => run(() => demo.friendPays())} />
        </View>
      ) : null}
    </Screen>
  );
}

function Step({ n, text }: { n: number; text: string }) {
  return (
    <View style={s.step}>
      <View style={s.stepN}>
        <Text style={s.stepNT}>{n}</Text>
      </View>
      <Text style={s.stepT}>{text}</Text>
    </View>
  );
}

function Rule({ text }: { text: string }) {
  return (
    <View style={{ flexDirection: 'row', gap: 6 }}>
      <Text style={s.ruleT}>·</Text>
      <Text style={[s.ruleT, { flex: 1 }]}>{text}</Text>
    </View>
  );
}

const s = StyleSheet.create({
  hero: { backgroundColor: C.acc, borderRadius: 20, padding: 20, gap: 8 },
  heroT: { fontSize: 24, fontWeight: '800', color: '#fff', lineHeight: 32, letterSpacing: -0.4 },
  heroS: { fontSize: 14, color: '#fff', opacity: 0.92, lineHeight: 20 },
  codeBox: { borderWidth: 1, borderColor: C.line, borderRadius: 18, padding: 16, gap: 10, alignItems: 'center' },
  codeK: { fontSize: 13, color: C.mut, fontWeight: '600' },
  code: { fontSize: 32, fontWeight: '800', color: C.ink, letterSpacing: 6 },
  codeBtns: { flexDirection: 'row', gap: 8, alignSelf: 'stretch', alignItems: 'center' },
  copy: { height: 52, paddingHorizontal: 16, borderRadius: 14, borderWidth: 1, borderColor: C.line, flexDirection: 'row', alignItems: 'center', gap: 6 },
  copyT: { fontSize: 15, fontWeight: '700', color: C.ink },
  steps: { backgroundColor: C.soft, borderRadius: 16, padding: 14, gap: 10 },
  step: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  stepN: { width: 22, height: 22, borderRadius: 11, backgroundColor: C.ink, alignItems: 'center', justifyContent: 'center' },
  stepNT: { fontSize: 12, fontWeight: '800', color: '#fff' },
  stepT: { flex: 1, fontSize: 14, color: C.ink },
  head: { flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between' },
  sec: { fontSize: 16, fontWeight: '800', color: C.ink },
  secS: { fontSize: 13, color: C.accText, fontWeight: '700' },
  empty: { fontSize: 14, color: C.mut, lineHeight: 20 },
  box: { borderWidth: 1, borderColor: C.line, borderRadius: 14, paddingHorizontal: 14 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 12 },
  rowLine: { borderTopWidth: 1, borderTopColor: C.line },
  av: { width: 32, height: 32, borderRadius: 16, backgroundColor: C.accSoft, alignItems: 'center', justifyContent: 'center' },
  ph: { fontSize: 15, fontWeight: '700', color: C.ink },
  meta: { fontSize: 13, color: C.mut, lineHeight: 19 },
  pt: { fontSize: 15, fontWeight: '800', color: C.accText },
  when: { fontSize: 11, color: C.accText, fontWeight: '700' },
  off: { fontSize: 13, color: C.mut, fontWeight: '600' },
  enter: { gap: 8 },
  inRow: { flexDirection: 'row', gap: 8 },
  input: { flex: 1, minWidth: 0, height: 48, borderWidth: 1.5, borderColor: C.line, borderRadius: 12, paddingHorizontal: 14, fontSize: 17, fontWeight: '700', color: C.ink, letterSpacing: 2 },
  ok: { height: 48, paddingHorizontal: 18, borderRadius: 12, backgroundColor: C.ink, alignItems: 'center', justifyContent: 'center' },
  okT: { fontSize: 15, fontWeight: '800', color: '#fff' },
  rules: { backgroundColor: C.soft, borderRadius: 14, padding: 14, gap: 4 },
  ruleH: { fontSize: 14, fontWeight: '800', color: C.ink, marginBottom: 2 },
  ruleT: { fontSize: 13, color: C.mut, lineHeight: 19 },
  demo: { gap: 8 },
});
