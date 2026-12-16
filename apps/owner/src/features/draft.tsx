import { createContext, useContext, useState, type ReactNode } from 'react';

import { emptyDraft, type ShopDraft } from './shop-form';

type DraftCtx = { d: ShopDraft; set: (p: Partial<ShopDraft>) => void };
const Ctx = createContext<DraftCtx | null>(null);

/** 가게 등록 세 화면이 함께 채우는 초안 */
export function DraftProvider({ children }: { children: ReactNode }) {
  const [d, setD] = useState<ShopDraft>(emptyDraft);
  return <Ctx.Provider value={{ d, set: (p) => setD((x) => ({ ...x, ...p })) }}>{children}</Ctx.Provider>;
}

export const useDraft = () => {
  const c = useContext(Ctx);
  if (!c) throw new Error('가게 등록 화면 밖이에요.');
  return c;
};
