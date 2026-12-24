import { useEffect, useState } from 'react';

interface Lock {
  release(): Promise<void>;
}
interface WakeLockApi {
  request(kind: 'screen'): Promise<Lock>;
}

/**
 * Keeps the screen on while the code screen is open (PC-08): asked for again whenever the page
 * becomes visible, released on close. Returns false when the browser has no wake lock, and the
 * screen then says so.
 */
export function useWakeLock(): boolean {
  const api = (navigator as unknown as { wakeLock?: WakeLockApi }).wakeLock;
  const [supported] = useState(api !== undefined);
  useEffect(() => {
    if (api === undefined) return undefined;
    let lock: Lock | undefined;
    let closed = false;
    const ask = () => {
      if (document.visibilityState !== 'visible') return;
      api.request('screen').then(
        (l) => {
          if (closed) void l.release();
          else lock = l;
        },
        () => undefined,
      );
    };
    ask();
    document.addEventListener('visibilitychange', ask);
    return () => {
      closed = true;
      document.removeEventListener('visibilitychange', ask);
      void lock?.release();
    };
  }, [api]);
  return supported;
}
