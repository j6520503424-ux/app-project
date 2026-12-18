import { dateLabel, toast, useBiz, won, type Booking, type Job, type Quote, type Review } from '@matgim/core';
import { router } from 'expo-router';
import { useEffect, useRef } from 'react';

type JSnap = { extras: Map<string, string>; paid: boolean; refunds: number };
const jsnap = (j: Job): JSnap => ({
  extras: new Map(j.extras.map((x) => [x.id, x.status])),
  paid: !!j.payment,
  refunds: (j.refunds ?? []).filter((r) => r.openedBy === 'customer').length,
});

/** 처음 불러온 것은 기억만 하고, 그 뒤에 새로 생기거나 바뀐 것만 넘긴다 */
function useDiff<T, S>(ready: boolean, list: T[], id: (t: T) => string, snap: (t: T) => S, on: (t: T, was: S | undefined) => void) {
  const seen = useRef<Map<string, S> | null>(null);
  const onRef = useRef(on);
  useEffect(() => {
    onRef.current = on;
  });
  useEffect(() => {
    if (!ready) return;
    const first = !seen.current;
    const prev = seen.current ?? new Map<string, S>();
    const next = new Map<string, S>();
    for (const t of list) {
      next.set(id(t), snap(t));
      if (!first) onRef.current(t, prev.get(id(t)));
    }
    seen.current = next;
    // id·snap 은 아래에서 고정된 함수만 넘긴다
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ready, list]);
}

const bId = (b: Booking) => b.id;
const bSnap = (b: Booking) => b.status;
const qId = (q: Quote) => q.id;
const qSnap = (q: Quote) => q.status;
const rId = (r: Review) => r.id;
const rSnap = () => true;

/**
 * 사장님 앱을 켜 둔 동안 손님 쪽 소식이 오면 화면 아래에 바로 알려 준다.
 * 새 예약 · 예약 취소 · 바꾼 시간에 대한 답 · QR 접수 · 추가 작업 답 · 결제 · 환불 요청 · 후기 · 견적
 */
export function useShopWatch() {
  const { ready, bookings, jobs, quotes, reviews } = useBiz();

  useDiff(ready, bookings, bId, bSnap, (b, was) => {
    const when = `${dateLabel(b.date)} ${b.time} · ${b.item}`;
    const open = { label: '보기', go: () => router.push({ pathname: '/booking/[id]', params: { id: b.id } }) };
    if (!was) {
      if (b.status === 'requested') toast('새 예약 요청이 왔어요', when, 'info', { ...open, label: '답하기' });
      else if (b.status === 'confirmed') toast('새 예약이 들어왔어요', `${when} · 바로 확정됐어요`, 'done', open);
      return;
    }
    if (was === b.status) return;
    if (was === 'proposed' && b.status === 'confirmed') toast('손님이 바꾼 시간에 동의했어요', when, 'done', open);
    else if (b.status === 'cancelled' && b.cancelledBy === 'customer') toast('손님이 예약을 취소했어요', when, 'info', open);
  });

  const seenJ = useRef<Map<string, JSnap> | null>(null);
  useEffect(() => {
    if (!ready) return;
    const first = !seenJ.current;
    const prev = seenJ.current ?? new Map<string, JSnap>();
    const next = new Map<string, JSnap>();
    for (const j of jobs) {
      const now = jsnap(j);
      next.set(j.id, now);
      if (first) continue;
      const was = prev.get(j.id);
      const open = { label: '보기', go: () => router.push({ pathname: '/job/[id]', params: { id: j.id } }) };
      if (!was) {
        if (j.walkIn) toast('가게 QR로 손님이 접수했어요', `${j.item} · ${j.service}`, 'info', open);
        continue;
      }
      for (const x of j.extras) {
        const w = was.extras.get(x.id);
        if (w === 'pending' && x.status === 'approved') toast('손님이 추가 작업에 동의했어요', `${j.item} · ${x.title} +${won(x.amount)}`, 'done', open);
        else if (w === 'pending' && x.status === 'declined') toast('손님이 추가 작업은 안 한대요', `${j.item} · ${x.title}${x.alt ? ` → ${x.alt}` : ''}`, 'info', open);
      }
      if (!was.paid && j.payment) toast(`결제가 들어왔어요 · ${won(j.payment.total)}`, `${j.item} · 정산 예정에 들어갔어요`, 'done', open);
      if (now.refunds > was.refunds) toast('손님이 환불을 요청했어요', `${j.item} · 답해 주세요`, 'err', { ...open, label: '답하기' });
    }
    seenJ.current = next;
  }, [ready, jobs]);

  useDiff(ready, reviews, rId, rSnap, (r, was) => {
    if (was) return;
    toast(`새 후기가 왔어요 · ★${r.rating}`, r.text.slice(0, 60), 'done', { label: '보기', go: () => router.push({ pathname: '/review/[id]', params: { id: r.id } }) });
  });

  useDiff(ready, quotes, qId, qSnap, (q, was) => {
    const open = { label: '보기', go: () => router.push({ pathname: '/quote/[id]', params: { id: q.id } }) };
    if (!was) {
      if (q.status === 'requested') toast('새 견적 요청이 왔어요', [q.title, q.area].filter(Boolean).join(' · '), 'info', open);
      return;
    }
    if (was === q.status) return;
    if (q.status === 'accepted') toast('손님이 견적을 수락했어요', `${q.title} · 맡은 일에 들어왔어요`, 'done', open);
    else if (q.status === 'cancelled') toast('손님이 견적 요청을 거뒀어요', q.title, 'info', open);
  });
}
