import { useEffect, useRef, useState } from 'react';
import { clearFilter } from '../screens/filter';
import { sessionStatus, type AuthPort, type Session } from '../auth/session';

export type EndNotice = 'expired' | 'inactive' | undefined;
const CHECK_MS = 15_000;

export interface Guarded {
  readonly session: Session | null;
  readonly notice: EndNotice;
  readonly start: (s: Session) => void;
  readonly end: (notice: EndNotice) => void;
}

/** Calls `check` every 15 seconds and when the tab returns; counts real use as activity. */
function watch(check: () => void, touch: () => void): () => void {
  const timer = window.setInterval(check, CHECK_MS);
  window.addEventListener('pointerdown', touch);
  window.addEventListener('keydown', touch);
  document.addEventListener('visibilitychange', check);
  check();
  return () => {
    window.clearInterval(timer);
    window.removeEventListener('pointerdown', touch);
    window.removeEventListener('keydown', touch);
    document.removeEventListener('visibilitychange', check);
  };
}

/** Ends the session on inactivity or at the total limit (R-SEC-007 client side). */
export function useSessionGuard(auth: AuthPort, now: () => number): Guarded {
  const [session, setSession] = useState<Session | null>(() => auth.current());
  const [notice, setNotice] = useState<EndNotice>(undefined);
  const live = useRef(session);
  live.current = session;
  const end = (n: EndNotice) => {
    auth.signOut();
    clearFilter();
    setSession(null);
    setNotice(n);
  };
  useEffect(() => {
    const check = () => {
      if (live.current === null) return;
      const current = auth.current();
      const status = current === null ? 'expired' : sessionStatus(current, now());
      if (status !== 'active') end(status === 'inactive' ? 'inactive' : 'expired');
    };
    const touch = () => {
      const current = auth.current();
      if (current !== null && sessionStatus(current, now()) === 'active') auth.touch(now());
    };
    return watch(check, touch);
  }, []);
  const start = (s: Session) => {
    setNotice(undefined);
    setSession(s);
  };
  return { session, notice, start, end };
}
