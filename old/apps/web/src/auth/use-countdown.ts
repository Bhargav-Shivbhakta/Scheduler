import { useEffect, useState } from 'react';
import { resendLeft } from './email-link';

/** Seconds left before another link may be sent; ticks once a second from `sentAt`. */
export function useResendCountdown(sentAt: number | undefined, now: () => number): number {
  const [left, setLeft] = useState(() => (sentAt === undefined ? 0 : resendLeft(sentAt, now())));
  useEffect(() => {
    if (sentAt === undefined) return undefined;
    const tick = () => setLeft(resendLeft(sentAt, now()));
    tick();
    const timer = window.setInterval(tick, 1000);
    return () => window.clearInterval(timer);
  }, [sentAt]);
  return left;
}
