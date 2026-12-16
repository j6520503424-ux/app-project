import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';

import type { ConsentItem, Consents } from '../consent';
import type { AppRole, AuthService, MatgimUser, PhoneMode } from './types';

type Flow = { phone: string; consents: Consents; mode: PhoneMode };

type Ctx = {
  role: AppRole;
  auth: AuthService;
  user: MatgimUser | null;
  ready: boolean;
  /** 로그인은 됐지만 알림 받을 번호가 아직 없는 사람(카카오·애플로 처음 들어온 사람). */
  needsPhone: boolean;
  consentItems: ConsentItem[];
  flow: Flow;
  setFlow: (f: Partial<Flow>) => void;
};

const AuthCtx = createContext<Ctx | null>(null);

export function AuthProvider(props: { role: AppRole; auth: AuthService; consentItems: ConsentItem[]; children: ReactNode }) {
  const { auth, role, consentItems } = props;
  const [user, setUser] = useState<MatgimUser | null>(null);
  const [ready, setReady] = useState(false);
  const [flow, setFlowState] = useState<Flow>({ phone: '', consents: {}, mode: 'signin' });
  useEffect(() => {
    let alive = true;
    auth.getUser().then((u) => {
      if (alive) {
        setUser(u);
        setReady(true);
      }
    });
    const off = auth.onChange((u) => setUser(u));
    return () => {
      alive = false;
      off();
    };
  }, [auth]);
  const value = useMemo<Ctx>(
    () => ({
      role,
      auth,
      user,
      ready,
      needsPhone: !!user && !user.phone,
      consentItems,
      flow,
      setFlow: (f) => setFlowState((p) => ({ ...p, ...f })),
    }),
    [role, auth, user, ready, consentItems, flow],
  );
  return <AuthCtx.Provider value={value}>{props.children}</AuthCtx.Provider>;
}

export function useAuth(): Ctx {
  const c = useContext(AuthCtx);
  if (!c) throw new Error('useAuth는 AuthProvider 안에서 써야 해요.');
  return c;
}
