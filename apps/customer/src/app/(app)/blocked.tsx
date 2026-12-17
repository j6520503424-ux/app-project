import { Btn, colors as C, Note, Screen, useMarket } from '@matgim/core';
import { router } from 'expo-router';
import { StyleSheet, Text, View } from 'react-native';

import { notify, run } from '@/features/notify';
import { Empty } from '@/features/parts';

/** 차단한 사용자: 이 사람들의 후기는 나에게 보이지 않는다. 풀면 다시 보인다. */
export default function Blocked() {
  const { blocked, unblock } = useMarket();
  return (
    <Screen onBack={() => router.back()} title="차단한 사용자">
      {blocked.map((b) => (
        <View key={b.id} style={s.row}>
          <View style={{ flex: 1, gap: 2 }}>
            <Text style={s.t}>{b.label}</Text>
            <Text style={s.d}>{b.at.slice(0, 10).replace(/-/g, '. ')} 차단</Text>
          </View>
          <Btn label="풀기" kind="line" onPress={() => run(async () => { await unblock(b.id); notify('차단을 풀었어요', `${b.label}의 후기가 다시 보여요.`); })} />
        </View>
      ))}
      {!blocked.length ? <Empty icon="person-remove-outline" title="차단한 사용자가 없어요" sub="후기 아래 ‘신고·차단’에서 차단할 수 있어요." /> : null}
      <Note>차단한 사람의 후기는 나에게만 보이지 않아요. 상대에게는 알리지 않아요.</Note>
    </Screen>
  );
}

const s = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, borderBottomWidth: 1, borderBottomColor: C.line, paddingVertical: 12 },
  t: { fontSize: 15, fontWeight: '700', color: C.ink },
  d: { fontSize: 12, color: C.mut },
});
