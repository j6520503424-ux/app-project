import { toHm, toMin } from '../biz/booking';
import { won } from '../biz/money';
import type { ShopProfile } from '../biz/profile';
import { pendingExtra, totalOf, type Job } from '../biz/types';

/** 손님이 고르는 지역 (시·도). 가게 주소의 첫 낱말과 맞춘다. */
export const REGIONS = ['전국', '서울', '경기', '인천', '부산', '대구', '광주', '대전', '울산', '세종', '강원', '충북', '충남', '전북', '전남', '경북', '경남', '제주'] as const;
export const regionOf = (address: string) => address.trim().split(/\s+/)[0] ?? '';

/** 손님 화면 큰 글씨: "세차 중이에요" */
export function headline(j: Job, st: readonly string[]): { text: string; tone: 'acc' | 'warn' | 'ok' | 'mut' } {
  if (pendingExtra(j)) return { text: '추가 작업을 물어봤어요', tone: 'warn' };
  if (j.stage === 0) return { text: '접수됐어요', tone: 'acc' };
  if (j.stage === 1) return { text: `${st[1]}했어요`, tone: 'acc' };
  if (j.stage === 2) return { text: `${st[2]}이에요`, tone: 'acc' };
  if (j.stage === 3) return { text: `${st[3]}! 결제해 주세요`, tone: 'ok' };
  return { text: `${st[4]}까지 끝났어요`, tone: 'mut' };
}

/** 끝나는 시간 어림: 맡긴 시각 + 가격표의 걸리는 시간. 모르면 null */
export function etaOf(j: Job, profile: Pick<ShopProfile, 'menu'>): string | null {
  if (j.stage >= 3) return null;
  const m = profile.menu.find((x) => x.name === j.service);
  if (!m?.minutes || m.minutes > 12 * 60) return null;
  const end = new Date(new Date(j.createdAt).getTime() + m.minutes * 60000);
  if (end.toDateString() !== new Date().toDateString()) return `${end.getMonth() + 1}/${end.getDate()} ${toHm(end.getHours() * 60 + end.getMinutes())}쯤`;
  const mm = Math.ceil((end.getHours() * 60 + end.getMinutes()) / 10) * 10;
  return end.getTime() < Date.now() ? '곧' : `${toHm(Math.min(mm, toMin('23:50')))}쯤`;
}

/** 사장님 기록(사장님 말투)을 손님 말투로 */
export function customerTimeline(j: Job, st: readonly string[]): { at: string; text: string; warn?: boolean }[] {
  return j.events.map((e) => {
    const t = e.text;
    let text = t;
    let warn = false;
    if (/^접수|^예약 손님 도착|^손님이 가게 QR로 접수/.test(t)) text = '맡겼어요';
    else if (/기록을 손님에게 보냈어요/.test(t)) text = `${st[1]} · 사진 ${t.match(/사진 (\d+)장/)?.[1] ?? ''}장을 받았어요`;
    else if (/시작 알림/.test(t)) text = `${st[2]} 시작`;
    else if (/^추가 작업 동의 요청 · (.+)$/.test(t)) {
      text = `사장님이 추가 작업을 물어봤어요 · ${t.replace(/^추가 작업 동의 요청 · /, '')}`;
      warn = true;
    } else if (/^손님이 동의했어요/.test(t)) text = `추가 작업에 동의했어요 · ${t.replace(/^.*\) · /, '')}`;
    else if (/^손님이 거절했어요/.test(t)) text = `추가 작업은 안 하기로 했어요 · ${t.replace(/^손님이 거절했어요 · /, '')}`;
    else if (/완료 알림과 결제 요청/.test(t)) text = `${st[3]} · 결제 요청 ${won(totalOf(j))}`;
    else if (/^결제 완료/.test(t)) text = t.replace(/ · .*$/, '') + ` · ${st[4]}`;
    return { at: e.at, text, warn };
  });
}

/** "오후 2:05" 대신 "14:05" (오늘), 다른 날은 "12/15 14:05" */
export function clock(iso: string) {
  const d = new Date(iso);
  const hm = toHm(d.getHours() * 60 + d.getMinutes());
  return d.toDateString() === new Date().toDateString() ? hm : `${d.getMonth() + 1}/${d.getDate()} ${hm}`;
}
