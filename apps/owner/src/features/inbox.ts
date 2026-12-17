import type Ionicons from '@expo/vector-icons/Ionicons';
import { commas, dateLabel, storage, won, type Booking, type Job, type Review } from '@matgim/core';
import type { Href } from 'expo-router';
import { useEffect, useSyncExternalStore } from 'react';

export type OwnerNote = {
  key: string;
  at: string;
  icon: keyof typeof Ionicons.glyphMap;
  tone: 'acc' | 'ok' | 'warn' | 'mut';
  title: string;
  body: string;
  href: Href;
};

const md = (iso: string) => {
  const d = new Date(iso);
  return `${d.getMonth() + 1}/${d.getDate()}`;
};
const head = (s: string) => s.split(' · ')[0];

/** 가게에 생긴 일을 알림으로: 예약 들어옴·손님 취소·자동 취소, 추가금 답, 결제, 후기 */
export function ownerInbox(jobs: Job[], bookings: Booking[], reviews: Review[]): OwnerNote[] {
  const out: OwnerNote[] = [];
  for (const b of bookings) {
    const when = `${dateLabel(b.date, true)} ${b.time}`;
    const href: Href = { pathname: '/booking/[id]', params: { id: b.id } };
    out.push({
      key: `b-new-${b.id}`,
      at: b.createdAt,
      icon: 'calendar',
      tone: b.status === 'requested' ? 'acc' : 'mut',
      title: b.status === 'requested' ? '예약 요청이 왔어요 · 답해 주세요' : '예약이 들어왔어요',
      body: `${when} · ${b.service} · ${head(b.item)}`,
      href,
    });
    if (b.status === 'cancelled' && b.cancelledBy === 'customer')
      out.push({ key: `b-cx-${b.id}`, at: b.updatedAt, icon: 'close-circle', tone: 'warn', title: '손님이 예약을 취소했어요', body: `${when} · ${b.service}${b.reason ? ` · ${b.reason}` : ''}`, href });
    if (b.status === 'cancelled' && b.cancelledBy === 'auto')
      out.push({ key: `b-auto-${b.id}`, at: b.updatedAt, icon: 'alarm', tone: 'warn', title: '답이 늦어 예약이 자동 취소됐어요', body: `${when} · ${b.service}`, href });
  }
  for (const j of jobs) {
    const href: Href = { pathname: '/job/[id]', params: { id: j.id } };
    for (const x of j.extras)
      if (x.decidedAt && x.status !== 'pending')
        out.push({
          key: `x-${x.id}`,
          at: x.decidedAt,
          icon: x.status === 'approved' ? 'checkmark-circle' : 'remove-circle',
          tone: x.status === 'approved' ? 'ok' : 'warn',
          title: x.status === 'approved' ? '손님이 추가 작업에 동의했어요' : '손님이 추가 작업을 거절했어요',
          body: `${head(j.item || j.service)} · ${x.title} ${won(x.amount)}`,
          href,
        });
    if (j.payment)
      out.push({
        key: `p-${j.id}`,
        at: j.payment.paidAt,
        icon: 'card',
        tone: 'ok',
        title: '손님이 결제했어요',
        body: `${head(j.item || j.service)} · ${won(j.payment.total)}${j.payment.usedPoints ? ` (포인트 ${commas(j.payment.usedPoints)}P 포함)` : ''} · ${md(j.payment.payoutOn)} 입금 예정`,
        href,
      });
  }
  for (const r of reviews)
    out.push({
      key: `r-${r.id}`,
      at: r.createdAt,
      icon: 'star',
      tone: r.rating <= 2 ? 'warn' : 'acc',
      title: `새 후기 ★${r.rating}${r.reply ? '' : ' · 답글을 달아 보세요'}`,
      body: r.text ? r.text.slice(0, 60) : r.service,
      href: { pathname: '/review/[id]', params: { id: r.id } },
    });
  return out.sort((a, b) => b.at.localeCompare(a.at)).slice(0, 80);
}

// 알림을 어디까지 봤는지 (가게별). 여러 화면이 같은 값을 보도록 한곳에 둔다.
const KEY = 'matgim-owner-seen';
let seen: Record<string, string> = {};
let loaded = false;
const subs = new Set<() => void>();
const emit = () => subs.forEach((f) => f());
const subscribe = (f: () => void) => {
  subs.add(f);
  return () => {
    subs.delete(f);
  };
};

/** 마지막으로 알림함을 연 때. 한 번도 안 열었으면 하루 전부터를 새 알림으로 본다. */
export function useSeenAt(shopId: string | undefined): string {
  const v = useSyncExternalStore(subscribe, () => (shopId ? (seen[shopId] ?? '') : ''));
  useEffect(() => {
    if (loaded) return;
    loaded = true;
    storage.getItem(KEY).then((raw) => {
      if (!raw) return;
      try {
        seen = { ...JSON.parse(raw), ...seen };
        emit();
      } catch {
        // 깨진 값은 무시
      }
    });
  }, []);
  return v || dayAgo();
}

// 날짜가 바뀌는 순간에만 값이 달라지도록 분 단위로 자른다 (렌더마다 같은 값).
const dayAgo = () => new Date(Math.floor((Date.now() - 86400000) / 60000) * 60000).toISOString();

export function markSeen(shopId: string) {
  seen = { ...seen, [shopId]: new Date().toISOString() };
  emit();
  storage.setItem(KEY, JSON.stringify(seen));
}
