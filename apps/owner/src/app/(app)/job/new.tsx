import { Btn, colors as C, commas, digitsOnly, Field, formatKrPhone, H, industryOf, isKrMobile, Note, parseWon, priceText, Screen, useBiz, josa } from '@matgim/core';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { router } from 'expo-router';
import { useState } from 'react';

import { run } from '@/features/notify';

export default function NewJob() {
  const { shop, createJob, profile } = useBiz();
  const ind = industryOf(shop?.industry);
  const [phone, setPhone] = useState('');
  const [item, setItem] = useState('');
  const [service, setService] = useState('');
  const [price, setPrice] = useState('');
  const [note, setNote] = useState('');
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);

  const save = async () => {
    const e: Record<string, string> = {};
    if (!isKrMobile(phone)) e.phone = '손님 휴대폰 번호를 확인해 주세요. 진행 알림이 이 번호로 가요.';
    if (!item.trim()) e.item = `${josa(ind.itemLabel, '을', '를')} 적어 주세요.`;
    if (!service.trim()) e.service = '어떤 작업인지 적어 주세요.';
    if (parseWon(price) <= 0) e.price = '기본 금액을 적어 주세요. 추가 작업은 나중에 동의를 받아 더해요.';
    setErrors(e);
    if (Object.keys(e).length) return;
    setBusy(true);
    let id = '';
    const ok = await run(async () => {
      id = (await createJob({ customerPhone: digitsOnly(phone), item: item.trim(), service: service.trim(), basePrice: parseWon(price), note: note.trim() })).id;
    });
    setBusy(false);
    if (ok) router.replace({ pathname: '/job/[id]', params: { id } });
  };

  return (
    <Screen
      title="번호로 직접 접수"
      onBack={() => router.back()}
      footer={
        <>
          <Btn label="접수하고 사진 찍기" onPress={save} busy={busy} />
          <Note>손님 휴대폰으로 맡김 알림톡이 가고, 손님은 앱 없이도 진행 상황을 볼 수 있어요.</Note>
        </>
      }>
      <Field
        label="손님 휴대폰 번호"
        value={formatKrPhone(phone)}
        onChangeText={(v) => setPhone(digitsOnly(v))}
        placeholder="010-0000-0000"
        keyboardType="phone-pad"
        big
        error={errors.phone}
        autoFocus
      />
      {profile.menu.length ? (
        <>
          <H sub="고르면 작업과 금액이 채워져요.">가격표에서 고르기</H>
          <View style={s.menu}>
            {profile.menu.map((m) => {
              const on = service === m.name;
              return (
                <Pressable
                  key={m.id}
                  onPress={() => {
                    setService(m.name);
                    setPrice(String(m.price));
                  }}
                  style={[s.chip, on && s.on]}
                  accessibilityRole="button"
                  accessibilityState={{ selected: on }}>
                  <Text style={[s.ct, on && s.onT]}>{m.name}</Text>
                  <Text style={s.cp}>{priceText(m)}</Text>
                </Pressable>
              );
            })}
          </View>
        </>
      ) : null}
      <Field label={ind.itemLabel} value={item} onChangeText={setItem} placeholder={`예: ${ind.itemHint}`} error={errors.item} />
      <Field label="작업" value={service} onChangeText={setService} placeholder={`예: ${ind.serviceHint}`} error={errors.service} />
      <Field
        label="기본 금액"
        value={price ? commas(parseWon(price)) : ''}
        onChangeText={setPrice}
        placeholder={commas(ind.priceHint)}
        keyboardType="number-pad"
        suffix="원"
        error={errors.price}
      />
      <Field
        label="맡을 때 이미 있던 손상·특이사항 (선택)"
        value={note}
        onChangeText={setNote}
        placeholder={`예: ${ind.checks[0]}에 기존 흠집`}
        multiline
        hint="사진과 함께 손님에게 보내져서, 나중에 ‘원래 있던 거’라는 증거가 돼요."
      />
    </Screen>
  );
}

const s = StyleSheet.create({
  menu: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  chip: { paddingHorizontal: 12, paddingVertical: 8, borderRadius: 12, borderWidth: 1.5, borderColor: C.line, gap: 1 },
  on: { borderColor: C.accText, backgroundColor: C.accSoft },
  ct: { fontSize: 14, fontWeight: '700', color: C.ink },
  onT: { color: C.accText },
  cp: { fontSize: 12, color: C.mut },
});
