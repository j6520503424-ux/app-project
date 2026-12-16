import type { Booking } from '@matgim/core';

/** 손님에게 보이는 예약 상태 */
export const MY_BOOKING: Record<Booking['status'], { text: string; tone: 'acc' | 'warn' | 'ok' | 'mut' | 'dark' }> = {
  requested: { text: '사장님 답 기다리는 중', tone: 'warn' },
  proposed: { text: '시간 바꾸자는 제안', tone: 'acc' },
  confirmed: { text: '예약 확정', tone: 'ok' },
  done: { text: '맡김', tone: 'dark' },
  declined: { text: '예약 안 됨', tone: 'mut' },
  cancelled: { text: '취소됨', tone: 'mut' },
  noshow: { text: '안 감', tone: 'mut' },
};

export const MY_CANCEL_REASONS = ['일정이 바뀌었어요', '다른 가게에 맡기기로 했어요', '시간을 잘못 골랐어요'];
