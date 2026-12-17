import { Btn, Card, colors as C, Note, Screen, shopLink, useAuth, useBiz } from '@matgim/core';
import { router } from 'expo-router';
import { StyleSheet, Text, View } from 'react-native';
import QRCode from 'react-native-qrcode-svg';

import { run } from '@/features/notify';

/** 예약 없이 온 손님: 손님이 가게 QR을 찍고 자기 폰에서 접수한다. 사장님은 입력하지 않는다. */
export default function WalkIn() {
  const { shop, demoWalkIn } = useBiz();
  const { auth } = useAuth();
  if (!shop) return null;
  const link = `${shopLink(shop.id)}?now=1`;
  return (
    <Screen
      title="예약 없이 온 손님"
      onBack={() => router.back()}
      footer={
        auth.demo ? (
          <Btn
            label="시연: 손님이 QR로 접수함"
            onPress={() =>
              run(async () => {
                const j = await demoWalkIn();
                router.replace({ pathname: '/job/[id]', params: { id: j.id } });
              })
            }
          />
        ) : (
          <Note>손님이 접수하면 ‘맡은 일’에 바로 뜨고, 그 작업 시간만큼 앱 예약 칸이 잠겨요. 완료 알림을 보내면 풀려요.</Note>
        )
      }>
      <Card style={s.poster}>
        <Text style={s.t}>손님 폰으로 이 QR을 찍게 해 주세요</Text>
        <View style={s.qr} accessibilityLabel={`${shop.name} 바로 접수 QR 코드`}>
          <QRCode value={link} size={200} color={C.ink} backgroundColor="#fff" />
        </View>
        <Text style={s.b}>손님이 자기 폰에서 작업을 고르고 번호를 인증하면 접수돼요. 사장님은 맡을 때 사진만 찍으면 돼요.</Text>
      </Card>
      <Note>계산대에 붙여 둔 가게 QR로도 똑같이 접수돼요.</Note>
      <Btn label="손님이 폰이 없어요 · 번호만 넣고 접수" kind="ghost" onPress={() => router.replace('/job/new')} />
    </Screen>
  );
}

const s = StyleSheet.create({
  poster: { alignItems: 'center', gap: 14, paddingVertical: 24 },
  t: { fontSize: 18, fontWeight: '800', color: C.ink, textAlign: 'center' },
  qr: { padding: 12, backgroundColor: '#fff', borderRadius: 12 },
  b: { fontSize: 14, color: C.mut, textAlign: 'center', lineHeight: 21 },
});
