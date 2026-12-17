import { Btn, Card, colors as C, industryOf, Note, Screen, shopLink, useBiz, josa } from '@matgim/core';
import { router } from 'expo-router';
import { Platform, Share, StyleSheet, Text, View } from 'react-native';
import QRCode from 'react-native-qrcode-svg';

import { notify } from '@/features/notify';

export default function ShopQr() {
  const { shop } = useBiz();
  if (!shop) return null;
  const link = shopLink(shop.id);
  const share = async () => {
    const message = `${josa(shop.name, '은', '는')} 맡김으로 진행 상황을 알려 드려요. 아래 링크에서 가게를 찜해 두고 예약하면 사진·추가금 동의·완료 알림을 폰으로 받아요.\n${link}`;
    try {
      if (Platform.OS === 'web') {
        const nav = globalThis.navigator as Navigator | undefined;
        if (nav?.share) await nav.share({ title: shop.name, text: message });
        else {
          await nav?.clipboard?.writeText(link);
          notify('링크를 복사했어요');
        }
      } else await Share.share({ message });
    } catch {
      // 공유 창을 닫은 경우
    }
  };
  return (
    <Screen title="가게 QR" onBack={() => router.back()} footer={<Btn label="링크 보내기 (문자·카톡)" onPress={share} />}>
      <Card style={s.poster}>
        <Text style={s.brand}>맡김</Text>
        <Text style={s.name}>{shop.name}</Text>
        <Text style={s.cap}>찍으면 맡김에서 가게가 열려요 · 가게에 와 있으면 바로 맡기고 {industryOf(shop.industry).stages.slice(1, 4).join(' → ')} 알림을 폰으로 받아요</Text>
        <View style={s.qr} accessibilityLabel={`${shop.name} 가게 QR 코드`}>
          <QRCode value={link} size={220} color={C.ink} backgroundColor="#fff" />
        </View>
        <Text style={s.link} selectable>
          {link}
        </Text>
      </Card>
      <Note>이 화면을 캡처해 계산대에 붙여 두거나 손님에게 바로 보여 주세요. 맡김으로 결제한 손님이 단골 수에 들어가고, 단골이 10명이면 수수료가 4.5%로 내려가요.</Note>
    </Screen>
  );
}

const s = StyleSheet.create({
  poster: { alignItems: 'center', paddingVertical: 24, gap: 10, borderWidth: 2, borderColor: C.ink },
  brand: { fontSize: 15, fontWeight: '800', color: C.accText, letterSpacing: 1 },
  name: { fontSize: 24, fontWeight: '800', color: C.ink, textAlign: 'center' },
  cap: { fontSize: 14, color: C.mut, textAlign: 'center', lineHeight: 20, paddingHorizontal: 8 },
  qr: { padding: 12, backgroundColor: '#fff', borderRadius: 12, marginTop: 6 },
  link: { fontSize: 12, color: C.mut },
});
