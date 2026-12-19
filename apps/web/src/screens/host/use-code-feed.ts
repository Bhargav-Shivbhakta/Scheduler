import { useEffect, useRef, useState } from 'react';
import { ApiError } from '../../api/errors';
import { useApp } from '../../app/ctx';
import {
  advance,
  received,
  refused,
  retryNow,
  START,
  viewOf,
  type CodeState,
  type View,
} from './code-machine';
import { useVisible } from './host-hooks';

export interface Feed {
  readonly view: View;
  /** The last refusal, as an error, so the screen can say why no code shows. */
  readonly error: ApiError | undefined;
  readonly refresh: () => void;
}

const toCode = (c: { code: string; qr: string; validUntil: string }) => ({
  value: c.code,
  qr: c.qr,
  validUntil: Date.parse(c.validUntil),
});

/**
 * One ISA's code, kept fresh by the pure timing in `code-machine.ts`: fetched 3 s before it ends,
 * swapped when it ends, blanked after the grace, never fetched while the page is hidden. The code
 * lives in this component's memory only (R-UX-073: no storage, address or log).
 */
// @rule R-UX-061
export function useCodeFeed(eventPath: string, personId: string, online: boolean): Feed {
  const { api, now } = useApp();
  const visible = useVisible();
  const [state, setState] = useState<CodeState>(START);
  const [error, setError] = useState<ApiError | undefined>(undefined);
  const ref = useRef(state);
  const had = useRef(false);
  const [, redraw] = useState(0);
  const set = (s: CodeState) => ((ref.current = s), setState(s));
  useEffect(() => {
    set(START);
    had.current = false;
    setError(undefined);
  }, [eventPath, personId]);
  useEffect(() => {
    // No ISA to show a code for (check-in closed, nobody waiting): never call with an empty id.
    if (personId === '') {
      set(START);
      return;
    }
    const tick = () => {
      const step = advance(ref.current, now(), { online, visible });
      set(step.state);
      redraw((n) => n + 1);
      if (!step.fetch) return;
      api.code(eventPath, personId).then(
        (c) => {
          had.current = true;
          setError(undefined);
          set(received(ref.current, toCode(c), now()));
        },
        (e: unknown) => {
          setError(e instanceof ApiError ? e : new ApiError('UNKNOWN'));
          set(refused(ref.current));
        },
      );
    };
    tick();
    const timer = window.setInterval(tick, 500);
    return () => window.clearInterval(timer);
  }, [api, now, eventPath, personId, online, visible]);
  const refresh = () => set(retryNow(ref.current));
  return { view: viewOf(state, now(), had.current), error, refresh };
}
