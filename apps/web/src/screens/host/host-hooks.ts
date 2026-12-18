import { useCallback, useEffect, useRef, useState } from 'react';
import { toApiError, type ApiError } from '../../api/errors';
import { useApp } from '../../app/ctx';

/** Whether this page is on screen. Nothing is fetched while it is hidden (PC-09, R-UX-073). */
export function useVisible(): boolean {
  const [visible, setVisible] = useState(() => document.visibilityState === 'visible');
  useEffect(() => {
    const on = () => setVisible(document.visibilityState === 'visible');
    document.addEventListener('visibilitychange', on);
    return () => document.removeEventListener('visibilitychange', on);
  }, []);
  return visible;
}

export interface Polled<T> {
  readonly data: T | undefined;
  readonly error: ApiError | undefined;
  /** True only before the first answer: later polls keep the last answer on screen. */
  readonly loading: boolean;
  readonly reload: () => void;
}

/**
 * Loads on mount, then every `everyMs` while the page is visible, and at once when it becomes
 * visible again or the network returns. A failed poll keeps the last answer and shows the error
 * beside it. Used for the audited host view: at most one call every 15 s (R-UX-073).
 */
// @rule R-UX-073
export function usePolled<T>(load: () => Promise<T>, everyMs: number, key = ''): Polled<T> {
  const visible = useVisible();
  const [state, setState] = useState<{ data?: T; error?: ApiError; loading: boolean }>({
    loading: true,
  });
  const loadRef = useRef(load);
  loadRef.current = load;
  const live = useRef(true);
  const run = useCallback(() => {
    loadRef
      .current()
      .then((data) => live.current && setState({ data, loading: false }))
      .catch(
        (e: unknown) =>
          live.current && setState((s) => ({ ...s, error: toApiError(e), loading: false })),
      );
  }, []);
  useEffect(() => {
    live.current = true;
    setState({ loading: true });
    return () => {
      live.current = false;
    };
  }, [key]);
  useEffect(() => {
    if (!visible) return undefined;
    run();
    const timer = window.setInterval(run, everyMs);
    window.addEventListener('online', run);
    return () => {
      window.clearInterval(timer);
      window.removeEventListener('online', run);
    };
  }, [visible, everyMs, run, key]);
  return { data: state.data, error: state.error, loading: state.loading, reload: run };
}

/** The server-corrected time, redrawn every `ms` (never the raw device clock; R-UX-076). */
export function useNow(ms = 1000): number {
  const { now } = useApp();
  const [value, setValue] = useState(now);
  useEffect(() => {
    const timer = window.setInterval(() => setValue(now()), ms);
    return () => window.clearInterval(timer);
  }, [now, ms]);
  return value;
}
