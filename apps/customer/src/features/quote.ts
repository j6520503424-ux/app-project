import type { QuoteView } from '@matgim/core';

export const QUOTE_TONE: Record<QuoteView, 'acc' | 'ok' | 'warn' | 'mut'> = {
  requested: 'mut', visit: 'acc', quoted: 'warn', accepted: 'ok', declined: 'mut', cancelled: 'mut', expired: 'mut',
};
