import type { QuoteView } from '@matgim/core';
import { router } from 'expo-router';

export const QUOTE_TONE: Record<QuoteView, 'acc' | 'ok' | 'warn' | 'mut'> = {
  requested: 'warn', visit: 'acc', quoted: 'acc', accepted: 'ok', declined: 'mut', cancelled: 'mut', expired: 'mut',
};
export const openQuote = (id: string) => router.push({ pathname: '/quote/[id]', params: { id } });
