import { dateLabel, refundLabel, won, type Booking, type Job, type MarketShop } from '@matgim/core';
import type { Href } from 'expo-router';

import { feedOf } from './feed';
import type { Icon } from './parts';

export type Note = { key: string; at: string; icon: Icon; tone: 'acc' | 'ok' | 'mut'; shop: string; title: string; body: string; href: Href };

/** 알림함: 가게가 보낸 소식(맡긴 일)과 예약 답을 최신순으로. 내가 한 일은 넣지 않는다. */
export function inboxOf(jobs: Job[], bookings: Booking[], shopOf: (id: string) => MarketShop | undefined): Note[] {
  const out: Note[] = [];
  for (const j of jobs) {
    const m = shopOf(j.shopId);
    if (!m) continue;
    const href: Href = { pathname: '/job/[id]', params: { id: j.id } };
    feedOf(j, m).forEach((f, i) => {
      const key = `j${j.id}:${i}`;
      if (f.kind === 'shop') out.push({ key, at: f.at, icon: f.photos?.length ? 'camera' : 'chatbubble-ellipses', tone: 'mut', shop: m.shop.name, title: f.photos?.length ? `사진 ${f.photos.length}장을 보냈어요` : f.text.split('\n')[0], body: `${j.item} · ${j.service}`, href });
      else if (f.kind === 'extra') out.push({ key, at: f.at, icon: 'alert-circle', tone: f.x.status === 'pending' ? 'acc' : 'mut', shop: m.shop.name, title: `추가 작업을 물어봤어요 · ${f.x.title} +${won(f.x.amount)}`, body: f.x.status === 'pending' ? '내가 동의해야만 진행돼요' : f.x.status === 'approved' ? '동의했어요' : f.x.status === 'withdrawn' ? '가게가 요청을 거뒀어요' : '안 하기로 했어요', href });
      else if (f.kind === 'done') out.push({ key, at: f.at, icon: 'checkmark-circle', tone: j.stage === 3 ? 'ok' : 'mut', shop: m.shop.name, title: f.text.split('!')[0] + ' · ' + won(f.amount), body: j.stage === 3 ? '결제하면 바로 찾아갈 수 있어요' : j.offlineAt ? '가게에서 결제했어요' : '결제했어요', href });
    });
    for (const r of j.refunds ?? []) {
      if (r.openedBy === 'customer' && r.status === 'requested') continue;
      const at = r.refundedAt ?? r.answeredAt ?? r.requestedAt;
      const l = refundLabel(r, 'customer');
      const tone = r.status === 'refunded' ? 'ok' : r.status === 'redo' || r.status === 'declined' ? 'acc' : 'mut';
      out.push({ key: `r${r.id}:${r.status}`, at, icon: 'receipt', tone, shop: m.shop.name, title: l.title, body: r.status === 'closed' ? `${j.item} · ${j.service}` : l.body || `${j.item} · ${j.service}`, href });
    }
  }
  for (const b of bookings) {
    const m = shopOf(b.shopId);
    if (!m || b.updatedAt === b.createdAt && b.status === 'requested') continue;
    const href: Href = { pathname: '/booking/[id]', params: { id: b.id } };
    const when = `${dateLabel(b.date, true)} ${b.time} · ${b.service}`;
    const base = { key: `b${b.id}`, at: b.updatedAt, shop: m.shop.name, href };
    if (b.status === 'confirmed') out.push({ ...base, icon: 'calendar', tone: 'ok', title: '예약이 확정됐어요', body: when });
    else if (b.status === 'proposed' && b.proposed) out.push({ ...base, icon: 'time', tone: 'acc', title: `${dateLabel(b.proposed.date, true)} ${b.proposed.time}은 어떠세요?`, body: `시간을 바꾸자고 했어요${b.reason ? ` · “${b.reason}”` : ''}` });
    else if (b.status === 'declined') out.push({ ...base, icon: 'close-circle', tone: 'mut', title: '예약을 받지 못했어요', body: b.reason ?? when });
    else if (b.status === 'cancelled' && b.cancelledBy !== 'customer') out.push({ ...base, icon: 'close-circle', tone: 'mut', title: b.cancelledBy === 'auto' ? '답이 없어 예약이 취소됐어요' : '가게가 예약을 취소했어요', body: b.reason ?? when });
  }
  return out.sort((a, b) => b.at.localeCompare(a.at));
}
