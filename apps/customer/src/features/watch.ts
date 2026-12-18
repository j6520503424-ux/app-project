import { industryOf, pendingExtra, readyText, useMarket, type Job, type Quote } from '@matgim/core';
import { router } from 'expo-router';
import { useEffect, useRef } from 'react';

import { toast } from './toast';

type Snap = { stage: number; extra: string | null; ready: string | null };
const snapOf = (j: Job): Snap => ({ stage: j.stage, extra: pendingExtra(j)?.id ?? null, ready: j.readyBy ?? null });

/**
 * 앱을 켜 둔 동안 가게 소식이 오면 화면 아래에 바로 알려 준다.
 * (처음 불러올 때는 조용히 기억만 하고, 그 뒤에 바뀐 것만 알린다)
 */
export function useJobWatch() {
  const { ready, jobs, quotes, shopOf } = useMarket();
  const seen = useRef<Map<string, Snap> | null>(null);
  const seenQ = useRef<Map<string, Quote['status']> | null>(null);

  useEffect(() => {
    if (!ready) return;
    const first = !seen.current;
    const prev = seen.current ?? new Map<string, Snap>();
    const next = new Map<string, Snap>();
    for (const j of jobs) {
      const now = snapOf(j);
      next.set(j.id, now);
      const was = prev.get(j.id);
      if (first || !was) continue;
      const m = shopOf(j.shopId);
      const name = m?.shop.name ?? '가게';
      const st = m ? industryOf(m.shop.industry).stages : ['접수', '맡음', '작업', '완료', '찾음'];
      const open = { label: '보기', go: () => router.push({ pathname: '/job/[id]', params: { id: j.id } }) };
      if (now.extra && now.extra !== was.extra) {
        toast(`${name}에서 추가 작업을 물어봤어요`, '동의해야 진행돼요. 사진과 금액을 확인해 주세요.', 'info', {
          label: '답하기',
          go: () => router.push({ pathname: '/extra/[id]', params: { id: j.id } }),
        });
      } else if (now.stage === 3 && was.stage < 3) {
        toast(`다 됐어요! ${j.item}`, `${name} · ${st[3]} 사진을 보내왔어요. 찾으러 가세요.`, 'done', open);
      } else if (now.stage === 1 && was.stage < 1) {
        toast(`${name}에서 맡았어요`, '맡을 때 사진이 도착했어요.', 'info', open);
      } else if (now.stage === 2 && was.stage < 2) {
        toast(`${st[2]} 시작했어요`, `${name} · ${j.item}`, 'info', open);
      } else if (now.ready && now.ready !== was.ready && now.stage < 3) {
        toast('완료 예정 시간을 알려 왔어요', `${name} · ${readyText(now.ready)}`, 'info', open);
      }
    }
    seen.current = next;
  }, [ready, jobs, shopOf]);

  useEffect(() => {
    if (!ready) return;
    const first = !seenQ.current;
    const prev = seenQ.current ?? new Map<string, Quote['status']>();
    const next = new Map<string, Quote['status']>();
    for (const q of quotes) {
      next.set(q.id, q.status);
      const was = prev.get(q.id);
      if (first || !was || was === q.status) continue;
      const name = shopOf(q.shopId)?.shop.name ?? '가게';
      const open = { label: '보기', go: () => router.push({ pathname: '/quote/[id]', params: { id: q.id } }) };
      if (q.status === 'quoted') toast('견적이 도착했어요', `${name} · ${q.title}`, 'done', open);
      else if (q.status === 'visit') toast('보러 올 날을 잡았어요', `${name} · ${q.title}`, 'info', open);
      else if (q.status === 'declined') toast(`${name}에서 답하기 어렵대요`, q.title, 'info', open);
    }
    seenQ.current = next;
  }, [ready, quotes, shopOf]);
}
