import Ionicons from '@expo/vector-icons/Ionicons';
import { Btn, colors as C, Field, Note, REPLY_TEMPLATES, REPORT_REASONS, REVIEW_MAX, Screen, useBiz } from '@matgim/core';
import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { run, toast } from '@/features/notify';
import { ReviewCard, shortDate } from '@/features/review-card';

/** 후기 한 건: 답글 달기·고치기·지우기, 맡김에 신고. 후기 자체는 고치거나 지울 수 없다. */
export default function ReviewDetail() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { reviews, jobs, replyReview, reportReview } = useBiz();
  const r = reviews.find((x) => x.id === id);
  const [text, setText] = useState(r?.reply?.text ?? '');
  const [busy, setBusy] = useState(false);
  const [reporting, setReporting] = useState(false);
  const [reason, setReason] = useState('');
  if (!r) return <Screen title="후기" onBack={() => router.back()}><Note>후기를 찾지 못했어요.</Note></Screen>;
  const job = jobs.find((j) => j.id === r.jobId);
  const changed = text.trim() !== (r.reply?.text ?? '');

  const save = async (v: string) => {
    setBusy(true);
    const ok = await run(() => replyReview(r.id, v));
    setBusy(false);
    if (!ok) return;
    toast(v.trim() ? '답글을 저장했어요' : '답글을 지웠어요');
    router.back();
  };

  return (
    <Screen
      title="후기"
      onBack={() => router.back()}
      footer={
        <View style={{ gap: 8 }}>
          <Btn label={r.reply ? '답글 고치기' : '답글 올리기'} busy={busy} disabled={!text.trim() || !changed} onPress={() => save(text)} />
          {r.reply ? <Btn label="답글 지우기" kind="ghost" onPress={() => save('')} /> : null}
        </View>
      }>
      <View style={s.card}>
        <ReviewCard r={r} full />
      </View>

      {job ? (
        <Pressable onPress={() => router.push(`/job/${job.id}`)} style={s.job} accessibilityRole="button" accessibilityLabel="이 후기를 남긴 작업 보기">
          <Ionicons name="document-text-outline" size={18} color={C.ink} />
          <View style={{ flex: 1 }}>
            <Text style={s.jobT} numberOfLines={1}>
              {job.item} · {job.service}
            </Text>
            <Text style={s.jobS}>{job.payment ? `${shortDate(job.payment.paidAt)} 결제 · 사진 ${job.photos.length}장 · 작업 기록 보기` : '작업 기록 보기'}</Text>
          </View>
          <Ionicons name="chevron-forward" size={17} color={C.mut} />
        </Pressable>
      ) : null}

      <Field
        label="사장님 답글"
        value={text}
        onChangeText={(v) => setText(v.slice(0, REVIEW_MAX.reply))}
        multiline
        placeholder="손님에게 고마움이나 다음에 고칠 점을 남겨 주세요"
        hint={`${text.length}/${REVIEW_MAX.reply}자 · 답글은 후기 아래에 모두에게 보여요.`}
        style={{ minHeight: 96, textAlignVertical: 'top' }}
      />
      <View style={s.tpls}>
        {REPLY_TEMPLATES.map((t) => (
          <Pressable key={t} onPress={() => setText(t)} style={s.tpl} accessibilityRole="button" accessibilityLabel={`예시 답글: ${t}`}>
            <Text style={s.tplT} numberOfLines={1}>
              {t}
            </Text>
          </Pressable>
        ))}
      </View>

      <View style={s.sep} />
      {r.report ? (
        <Note>{`신고한 이유: ${r.report.reason}. 맡김이 확인하기 전까지는 손님에게 그대로 보여요.`}</Note>
      ) : reporting ? (
        <View style={{ gap: 10 }}>
          <Text style={s.repH}>신고 이유</Text>
          <View style={s.tpls}>
            {REPORT_REASONS.map((x) => (
              <Pressable key={x} onPress={() => setReason(x)} style={[s.chip, reason === x && s.chipOn]} accessibilityRole="radio" accessibilityState={{ checked: reason === x }}>
                <Text style={[s.chipT, reason === x && { color: C.accText }]}>{x}</Text>
              </Pressable>
            ))}
          </View>
          <View style={{ flexDirection: 'row', gap: 8 }}>
            <Btn label="그만두기" kind="line" onPress={() => setReporting(false)} style={{ flex: 1 }} />
            <Btn label="맡김에 신고" disabled={!reason} onPress={() => run(async () => { await reportReview(r.id, reason); toast('맡김에 신고했어요', '맡김이 확인해요.'); })} style={{ flex: 1 }} />
          </View>
          <Note>맡김이 보고 규칙에 어긋나면 가려요. 별점이 낮다는 이유만으로는 가리지 않아요.</Note>
        </View>
      ) : (
        <Pressable onPress={() => setReporting(true)} style={s.repBtn} accessibilityRole="button" accessibilityLabel="이 후기 신고하기">
          <Ionicons name="flag-outline" size={15} color={C.mut} />
          <Text style={s.repBtnT}>이 후기 신고하기</Text>
        </Pressable>
      )}
      <Note>후기는 맡김으로 결제한 손님만 남길 수 있고, 사장님이 지우거나 고칠 수 없어요.</Note>
    </Screen>
  );
}

const s = StyleSheet.create({
  card: { borderWidth: 1, borderColor: C.line, borderRadius: 16, paddingHorizontal: 14 },
  job: { flexDirection: 'row', alignItems: 'center', gap: 10, backgroundColor: C.soft, borderRadius: 14, padding: 12 },
  jobT: { fontSize: 14, fontWeight: '700', color: C.ink },
  jobS: { fontSize: 12, color: C.mut, marginTop: 1 },
  tpls: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: -6 },
  tpl: { maxWidth: '100%', borderWidth: 1, borderColor: C.line, borderRadius: 999, paddingHorizontal: 12, paddingVertical: 7 },
  tplT: { fontSize: 12, color: C.ink },
  sep: { height: StyleSheet.hairlineWidth, backgroundColor: C.line },
  repH: { fontSize: 15, fontWeight: '800', color: C.ink },
  chip: { borderWidth: 1.5, borderColor: C.line, borderRadius: 999, paddingHorizontal: 12, paddingVertical: 8 },
  chipOn: { borderColor: C.accText, backgroundColor: C.accSoft },
  chipT: { fontSize: 13, fontWeight: '600', color: C.ink },
  repBtn: { flexDirection: 'row', alignItems: 'center', gap: 5, alignSelf: 'flex-start', paddingVertical: 4 },
  repBtnT: { fontSize: 13, color: C.mut, fontWeight: '600' },
});
