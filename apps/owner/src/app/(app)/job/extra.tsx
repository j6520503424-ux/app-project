import { Btn, Chips, commas, Field, industryOf, Note, parseWon, Screen, useBiz, useJob } from '@matgim/core';
import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';

import { run, toast } from '@/features/notify';
import { PhotoGrid } from '@/features/photo-grid';
import { pickPhotos } from '@/features/photos';

export default function ExtraRequest() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const job = useJob(id);
  const { shop, requestExtra } = useBiz();
  const ind = industryOf(shop?.industry);
  const [title, setTitle] = useState('');
  const [amount, setAmount] = useState('');
  const [reason, setReason] = useState('');
  const [alt, setAlt] = useState('');
  const [photo, setPhoto] = useState<string>();
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  if (!job) return null;

  const send = async () => {
    const e: Record<string, string> = {};
    if (!title.trim()) e.title = '어떤 작업인지 적어 주세요.';
    if (parseWon(amount) <= 0) e.amount = '금액을 적어 주세요.';
    if (reason.trim().length < 5) e.reason = '왜 필요한지 손님이 알 수 있게 적어 주세요.';
    setErrors(e);
    if (Object.keys(e).length) return;
    setBusy(true);
    const ok = await run(() => requestExtra(job.id, { title: title.trim(), amount: parseWon(amount), reason: reason.trim(), alt: alt.trim(), photoUri: photo }));
    setBusy(false);
    if (!ok) return;
    toast('손님에게 추가 작업을 물어봤어요', '손님이 답하면 바로 알려 드려요.', 'info');
    router.back();
  };

  return (
    <Screen
      title="추가 작업 동의 요청"
      onBack={() => router.back()}
      footer={
        <>
          <Btn label="손님에게 동의 요청 보내기" onPress={send} busy={busy} />
          <Note>손님이 문자 인증으로 동의해야 금액이 붙어요. 동의 기록은 분쟁 때 증거로 남아요.</Note>
        </>
      }>
      <Chips label="자주 쓰는 작업" options={ind.addPresets.map((p) => ({ value: p, label: p }))} value={title} onChange={setTitle} />
      <Field label="작업 이름" value={title} onChangeText={setTitle} placeholder="직접 적어도 돼요" error={errors.title} />
      <Field
        label="추가 금액"
        value={amount ? commas(parseWon(amount)) : ''}
        onChangeText={setAmount}
        keyboardType="number-pad"
        suffix="원"
        error={errors.amount}
      />
      <Field label="왜 필요한가요?" value={reason} onChangeText={setReason} placeholder="예: 귀 뒤 엉킴이 심해 빗질로 풀기 어려워요." multiline error={errors.reason} />
      <Field label="손님이 거절하면 (선택)" value={alt} onChangeText={setAlt} placeholder="예: 엉킨 부분만 짧게 정리할게요" hint="대신 할 수 있는 걸 적어 두면 손님이 고르기 쉬워요." />
      <PhotoGrid
        photos={photo ? [{ id: 'p', uri: photo, kind: 'extra', at: '' }] : []}
        onAdd={async () => {
          const u = await pickPhotos('camera', false);
          if (u[0]) setPhoto(u[0]);
        }}
        addLabel={photo ? '다시 찍기' : '근거 사진'}
      />
    </Screen>
  );
}
