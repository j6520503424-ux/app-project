import { Btn, colors as C, Chips, useBiz, type AddressHit, digitsOnly, Field, formatBizNo, formatTel, H, INDUSTRIES, INDUSTRY_GROUPS, isBizNo, isTel, type IndustryId, type ShopInput } from '@matgim/core';
import { useState } from 'react';
import { Image, Pressable, StyleSheet, Text, View } from 'react-native';

import { BANKS } from './banks';
import { pickPhotos } from './photos';

export type ShopDraft = ShopInput;

export const emptyDraft = (): ShopDraft => ({
  industry: '' as IndustryId,
  name: '',
  phone: '',
  address: '',
  addressDetail: '',
  bizNo: '',
  ownerName: '',
  bankAccount: { bank: '', account: '', holder: '', bankbookUri: '' },
});

export type Part = 'industry' | 'info' | 'biz';
export type Errors = Partial<Record<string, string>>;

export function validate(d: ShopDraft, parts: Part[]): Errors {
  const e: Errors = {};
  if (parts.includes('industry') && !d.industry) e.industry = '업종을 골라 주세요.';
  if (parts.includes('info')) {
    if (d.name.trim().length < 2) e.name = '가게 이름을 2자 이상 적어 주세요.';
    if (!isTel(d.phone)) e.phone = '손님이 걸 수 있는 가게 번호를 적어 주세요.';
    if (d.address.trim().length < 5) e.address = '도로명 주소를 적어 주세요. 근처 손님에게 가게를 보여 줄 때 써요.';
  }
  if (parts.includes('biz')) {
    if (!isBizNo(d.bizNo)) e.bizNo = '사업자등록번호 10자리를 다시 확인해 주세요.';
    if (d.ownerName.trim().length < 2) e.ownerName = '대표자 이름을 적어 주세요.';
    if (!d.bankAccount.bank) e.bank = '은행을 골라 주세요.';
    if (digitsOnly(d.bankAccount.account).length < 8) e.account = '계좌번호를 확인해 주세요.';
    if (d.bankAccount.holder.trim().length < 2) e.holder = '예금주를 적어 주세요.';
    if (!d.bankAccount.bankbookUri) e.bankbook = '통장 사본을 올려 주세요. 정산 계좌 확인에 필요해요.';
  }
  return e;
}

/** 고친 칸의 오류만 지운다 */
export function clearFor(e: Errors, p: Partial<ShopDraft>): Errors {
  const n = { ...e };
  for (const key of Object.keys(p)) {
    delete n[key];
    if (key === 'bankAccount') {
      delete n.bank;
      delete n.account;
      delete n.holder;
      delete n.bankbook;
    }
  }
  return n;
}

type P = { d: ShopDraft; set: (p: Partial<ShopDraft>) => void; errors: Errors };

export function IndustryPicker({ d, set }: P) {
  return (
    <View style={s.groups} accessibilityRole="radiogroup">
      {INDUSTRY_GROUPS.map((g) => (
        <View key={g} style={s.group}>
          <Text style={s.groupT}>{g}</Text>
          <View style={s.grid}>
            {INDUSTRIES.filter((i) => i.group === g).map((i) => {
              const on = d.industry === i.id;
              return (
                <Pressable
                  key={i.id}
                  accessibilityRole="radio"
                  accessibilityState={{ checked: on }}
                  onPress={() => set({ industry: i.id })}
                  style={[s.ind, on && s.indOn]}>
                  <Text style={[s.indT, on && s.indTOn]} numberOfLines={1} adjustsFontSizeToFit>
                    {i.name}
                  </Text>
                  <Text style={s.indSub} numberOfLines={2}>
                    {i.stages.slice(1, 4).join(' → ')}
                  </Text>
                </Pressable>
              );
            })}
          </View>
        </View>
      ))}
    </View>
  );
}

export function InfoFields({ d, set, errors }: P) {
  return (
    <>
      <Field label="가게 이름" value={d.name} onChangeText={(name) => set({ name })} placeholder="예: 포근 애견미용" error={errors.name} maxLength={30} />
      <Field
        label="가게 전화번호"
        value={formatTel(d.phone)}
        onChangeText={(v) => set({ phone: digitsOnly(v) })}
        placeholder="02-123-4567"
        keyboardType="phone-pad"
        error={errors.phone}
        hint="손님 알림에 함께 나가는 번호예요."
      />
      <AddressField value={d.address} onChange={(address) => set({ address })} error={errors.address} />
      <Field label="상세 주소 (선택)" value={d.addressDetail} onChangeText={(addressDetail) => set({ addressDetail })} placeholder="예: 1층 102호" />
    </>
  );
}

/**
 * 가게 주소: 실제 서버면 '주소 찾기'로 도로명 주소를 골라요 (손님 앱 '내 주변'·거리 표시에 쓰는 위치를 이 주소로 찾아요).
 * 시연판이나 검색이 안 될 때는 직접 적어요.
 */
function AddressField({ value, onChange, error }: { value: string; onChange: (v: string) => void; error?: string }) {
  const { searchAddress } = useBiz();
  const [hits, setHits] = useState<AddressHit[] | null>(null);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState('');
  const [picked, setPicked] = useState(false);
  const find = async () => {
    if (!searchAddress) return;
    const q = value.trim();
    if (q.length < 2) return setMsg('도로명이나 건물 이름을 2자 이상 적어 주세요.');
    setBusy(true);
    setMsg('');
    try {
      const r = await searchAddress(q);
      setHits(r);
      if (!r.length) setMsg('찾은 주소가 없어요. 도로명과 건물 번호까지 적어 보세요 (예: 망원로 12).');
    } catch (e) {
      setHits(null);
      setMsg((e as Error).message);
    } finally {
      setBusy(false);
    }
  };
  return (
    <View style={s.addr}>
      <Field
        label="주소"
        value={value}
        onChangeText={(v) => {
          onChange(v);
          setPicked(false);
        }}
        placeholder={searchAddress ? '도로명·건물 이름 (예: 망원로 12)' : '예: 서울 마포구 망원로 12'}
        error={error}
        hint={
          picked
            ? '✓ 지도에서 찾은 주소예요. 근처 손님에게 거리와 함께 보여요.'
            : searchAddress
              ? '적고 ‘주소 찾기’를 눌러 골라 주세요. 손님 앱에서 가까운 가게로 보여 줄 때 써요.'
              : undefined
        }
        returnKeyType={searchAddress ? 'search' : undefined}
        onSubmitEditing={searchAddress ? () => void find() : undefined}
      />
      {searchAddress ? <Btn label="주소 찾기" kind="line" busy={busy} onPress={() => void find()} /> : null}
      {msg ? <Text style={s.addrMsg}>{msg}</Text> : null}
      {hits?.length ? (
        <View style={s.hits} accessibilityRole="radiogroup" accessibilityLabel="찾은 주소">
          {hits.map((h, i) => (
            <Pressable
              key={`${h.road}|${h.jibun}|${i}`}
              accessibilityRole="radio"
              onPress={() => {
                onChange(h.road || h.jibun);
                setHits(null);
                setPicked(true);
                setMsg('');
              }}
              style={({ pressed }) => [s.hit, i > 0 && s.hitLine, pressed && { backgroundColor: C.soft }]}>
              <Text style={s.hitRoad}>{h.road || h.jibun}</Text>
              <Text style={s.hitSub} numberOfLines={1}>
                {[h.road ? `지번 ${h.jibun}` : '', h.building, h.zip ? `우편 ${h.zip}` : ''].filter(Boolean).join(' · ')}
              </Text>
            </Pressable>
          ))}
        </View>
      ) : null}
    </View>
  );
}

export function BizFields({ d, set, errors }: P) {
  const acc = d.bankAccount;
  const setAcc = (p: Partial<typeof acc>) => set({ bankAccount: { ...acc, ...p } });
  return (
    <>
      <Field
        label="사업자등록번호"
        value={formatBizNo(d.bizNo)}
        onChangeText={(v) => set({ bizNo: digitsOnly(v).slice(0, 10) })}
        placeholder="123-45-67890"
        keyboardType="number-pad"
        error={errors.bizNo}
        hint="휴·폐업 여부는 국세청에 자동으로 확인해요."
      />
      <Field
        label="대표자 이름"
        value={d.ownerName}
        onChangeText={(ownerName) => set({ ownerName, bankAccount: { ...acc, holder: acc.holder && acc.holder !== d.ownerName ? acc.holder : ownerName } })}
        placeholder="사업자등록증의 대표자"
        error={errors.ownerName}
      />
      <H sub="결제된 돈이 수수료를 뺀 뒤 이 계좌로 들어와요.">정산 받을 계좌</H>
      <Chips label="은행" options={BANKS.map((b) => ({ value: b, label: b }))} value={acc.bank} onChange={(bank) => setAcc({ bank })} />
      {errors.bank ? <Text style={s.err}>{errors.bank}</Text> : null}
      <Field
        label="계좌번호"
        value={acc.account}
        onChangeText={(v) => setAcc({ account: v.replace(/[^\d-]/g, '') })}
        placeholder="- 없이 숫자만"
        keyboardType="number-pad"
        error={errors.account}
      />
      <Field
        label="예금주"
        value={acc.holder}
        onChangeText={(holder) => setAcc({ holder })}
        error={errors.holder}
        hint="사업자 대표자나 상호와 같은 이름이어야 정산돼요. 1원 입금으로 확인해요."
      />
      <Bankbook uri={acc.bankbookUri} onPick={(bankbookUri) => setAcc({ bankbookUri })} error={errors.bankbook} />
    </>
  );
}

/** 통장 사본: 계좌번호·예금주·은행이 보이는 첫 장 */
function Bankbook({ uri, onPick, error }: { uri?: string; onPick: (uri: string) => void; error?: string }) {
  const pick = (from: 'camera' | 'library') => async () => {
    const [u] = await pickPhotos(from, false);
    if (u) onPick(u);
  };
  return (
    <View style={s.bb}>
      <Text style={s.bbLabel}>통장 사본</Text>
      <View style={[s.bbBox, error ? s.bbErr : null]}>
        {uri ? (
          <Image source={{ uri }} style={s.bbImg} resizeMode="contain" accessibilityLabel="올린 통장 사본" />
        ) : (
          <View style={s.bbEmpty}>
            <Text style={s.bbEmptyT}>통장 첫 장(계좌번호·예금주가 보이는 면)이나{'\n'}인터넷뱅킹의 통장 사본 화면</Text>
          </View>
        )}
        <View style={s.bbBtns}>
          <Btn label={uri ? '다시 찍기' : '사진 찍기'} kind="line" onPress={pick('camera')} style={s.bbBtn} />
          <Btn label="앨범에서" kind="line" onPress={pick('library')} style={s.bbBtn} />
        </View>
      </View>
      {error ? <Text style={s.err}>{error}</Text> : <Text style={s.bbHint}>위에 적은 계좌와 같은 통장이어야 해요. 정산 확인에만 쓰고 손님에게는 보이지 않아요.</Text>}
    </View>
  );
}

const s = StyleSheet.create({
  addr: { gap: 8 },
  addrMsg: { fontSize: 13, color: C.mut },
  hits: { borderWidth: 1, borderColor: C.line, borderRadius: 12, overflow: 'hidden', backgroundColor: '#fff' },
  hit: { paddingHorizontal: 14, paddingVertical: 11, gap: 2 },
  hitLine: { borderTopWidth: 1, borderTopColor: C.line },
  hitRoad: { fontSize: 15, fontWeight: '700', color: C.ink },
  hitSub: { fontSize: 12, color: C.mut },
  bb: { gap: 6 },
  bbLabel: { fontSize: 14, fontWeight: '600', color: C.mut },
  bbBox: { borderWidth: 1.5, borderColor: C.line, borderRadius: 14, padding: 12, gap: 10 },
  bbErr: { borderColor: C.danger },
  bbImg: { width: '100%', height: 180, borderRadius: 10, backgroundColor: C.soft },
  bbEmpty: { height: 110, borderRadius: 10, backgroundColor: C.soft, alignItems: 'center', justifyContent: 'center', padding: 12 },
  bbEmptyT: { fontSize: 13, color: C.mut, textAlign: 'center', lineHeight: 19 },
  bbBtns: { flexDirection: 'row', gap: 8 },
  bbBtn: { flex: 1, minHeight: 46 },
  bbHint: { fontSize: 13, color: C.mut, lineHeight: 19 },
  groups: { gap: 22 },
  group: { gap: 10 },
  groupT: { fontSize: 14, fontWeight: '700', color: C.mut },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  ind: { width: '48%', flexGrow: 1, minHeight: 72, borderRadius: 14, borderWidth: 1.5, borderColor: C.line, padding: 14, gap: 4, justifyContent: 'center' },
  indOn: { borderColor: C.accText, backgroundColor: C.accSoft },
  indT: { fontSize: 16, fontWeight: '700', color: C.ink },
  indTOn: { color: C.accText },
  indSub: { fontSize: 12, color: C.mut },
  err: { fontSize: 13, color: C.danger, marginTop: -6 },
});
