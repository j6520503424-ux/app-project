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

const DAYS = ['일', '월', '화', '수', '목', '금', '토'];
const startOfDay = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();

/** "오늘 15:00" · "내일 10:30" · "12월 20일(금) 15:00" (now가 null이면 늘 날짜로: 기록에 남길 때) */
export function readyText(iso: string, now: Date | null = new Date()): string {
  const d = new Date(iso);
  const hm = toHm(d.getHours() * 60 + d.getMinutes());
  const diff = now ? Math.round((startOfDay(d) - startOfDay(now)) / 86400000) : -1;
  if (diff === 0) return `오늘 ${hm}`;
  if (diff === 1) return `내일 ${hm}`;
  if (diff === 2) return `모레 ${hm}`;
  return `${d.getMonth() + 1}월 ${d.getDate()}일(${DAYS[d.getDay()]}) ${hm}`;
}

/**
 * 언제 끝나는지: 사장님이 알려 준 시간이 먼저, 없으면 가격표(걸리는 시간 · 맡겨 두는 날 수)로 어림.
 * progress: 맡긴 때부터 끝날 때까지 얼마나 왔는지 (0~1) · late: 예정이 지났는데 아직 완료 전
 */
export type ReadyInfo = { at: Date; from: 'shop' | 'menu'; text: string; progress: number; late: boolean; left: string };
export function readyInfo(j: Job, profile: Pick<ShopProfile, 'menu'>, now = new Date()): ReadyInfo | null {
  if (j.stage >= 3) return null;
  const start = new Date(j.createdAt).getTime();
  let at: Date | null = null;
  let from: ReadyInfo['from'] = 'shop';
  if (j.readyBy) at = new Date(j.readyBy);
  else {
    from = 'menu';
    const m = profile.menu.find((x) => x.name === j.service);
    if (m?.drop && m.readyDays) {
      const d = new Date(start + m.readyDays * 86400000);
      d.setHours(18, 0, 0, 0);
      at = d;
    } else if (m?.minutes && m.minutes <= 12 * 60) {
      const t = start + m.minutes * 60000;
      at = new Date(Math.ceil(t / 600000) * 600000); // 10분 단위로 올림
    }
  }
  if (!at || isNaN(at.getTime())) return null;
  const total = Math.max(at.getTime() - start, 60000);
  const progress = Math.min(1, Math.max(0, (now.getTime() - start) / total));
  const late = now.getTime() > at.getTime();
  const mins = Math.round((at.getTime() - now.getTime()) / 60000);
  const left = late ? '예정 시간이 지났어요' : mins < 60 ? `${Math.max(mins, 1)}분 남았어요` : mins < 24 * 60 ? `${Math.floor(mins / 60)}시간${mins % 60 >= 10 ? ` ${mins % 60}분` : ''} 남았어요` : `${Math.round(mins / 1440)}일 남았어요`;
  return { at, from, text: readyText(at.toISOString(), now), progress, late, left };
}

/** 끝나는 시간 한 줄: "오늘 15:00쯤" (모르면 null) */
export function etaOf(j: Job, profile: Pick<ShopProfile, 'menu'>): string | null {
  const r = readyInfo(j, profile);
  if (!r) return null;
  if (r.late) return r.from === 'shop' ? '조금 늦어져요' : '곧';
  return r.from === 'shop' ? r.text : `${r.text}쯤`;
}

/** 사장님 기록(사장님 말투)을 손님 말투로 */
export function customerTimeline(j: Job, st: readonly string[]): { at: string; text: string; warn?: boolean }[] {
  return j.events.map((e) => {
    const t = e.text;
    let text = t;
    let warn = false;
    if (/기록을 손님에게 보냈어요/.test(t)) text = `${st[1]} · 사진 ${t.match(/사진 (\d+)장/)?.[1] ?? ''}장을 받았어요`;
    else if (/^접수|^예약 손님 도착|^손님이 가게 QR로 접수/.test(t)) text = '맡겼어요';
    else if (/시작 알림/.test(t)) text = `${st[2]} 시작`;
    else if (/^추가 작업 동의 요청 · (.+)$/.test(t)) {
      text = `사장님이 추가 작업을 물어봤어요 · ${t.replace(/^추가 작업 동의 요청 · /, '')}`;
      warn = true;
    } else if (/^손님이 동의했어요/.test(t)) text = `추가 작업에 동의했어요 · ${t.replace(/^.*\) · /, '')}`;
    else if (/^손님이 거절했어요/.test(t)) text = `추가 작업은 안 하기로 했어요 · ${t.replace(/^손님이 거절했어요 · /, '')}`;
    else if (/완료 알림과 결제 요청/.test(t)) text = `${st[3]} · 결제 요청 ${won(totalOf(j))}`;
    else if (/^결제 완료/.test(t)) text = t.replace(/ · .*$/, '') + ` · ${st[4]}`;
    else if (/^완료 예정 · /.test(t)) text = `사장님이 완료 예정 시간을 알려 줬어요 · ${t.replace(/^완료 예정 · /, '')}`;
    return { at: e.at, text, warn };
  });
}

/** "오후 2:05" 대신 "14:05" (오늘), 다른 날은 "12/15 14:05" */
export function clock(iso: string) {
  const d = new Date(iso);
  const hm = toHm(d.getHours() * 60 + d.getMinutes());
  return d.toDateString() === new Date().toDateString() ? hm : `${d.getMonth() + 1}/${d.getDate()} ${hm}`;
}
