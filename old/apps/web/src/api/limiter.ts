/** The server allows at most 10 claim attempts per 10 seconds per person (T-35 (4)). */
export const CLAIM_LIMIT = { attempts: 10, windowMs: 10_000 } as const;

export interface Limiter {
  /** Returns 0 and counts the attempt, or the milliseconds to wait before the next one. */
  take(): number;
}

export function createLimiter(
  now: () => number,
  attempts: number = CLAIM_LIMIT.attempts,
  windowMs: number = CLAIM_LIMIT.windowMs,
): Limiter {
  const times: number[] = [];
  return {
    take() {
      const t = now();
      while (times.length > 0 && t - (times[0] ?? t) >= windowMs) times.shift();
      if (times.length >= attempts) return windowMs - (t - (times[0] ?? t));
      times.push(t);
      return 0;
    },
  };
}
