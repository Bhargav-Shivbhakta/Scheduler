/**
 * The device clock, corrected against the server's (P-56). A phone that is 5 minutes fast would
 * otherwise open check-in 5 minutes early, or show a request as late when it is not. Every
 * answer from the server carries its time (the HTTP `Date` header); `sync` stores the gap, and
 * `now` is the device clock plus that gap. Until the first answer the gap is zero.
 */
export interface Clock {
  readonly now: () => number;
  /** Records the server's time as read when an answer arrived. */
  readonly sync: (serverMs: number) => void;
  /** Server minus device, in milliseconds (positive when the device is behind). */
  readonly skew: () => number;
}

/** The largest correction applied. A bigger gap is a broken clock or a stale answer, not skew. */
export const MAX_SKEW_MS = 10 * 60_000;

// @rule R-UX-052
export function createClock(
  device: () => number = Date.now,
  warn: (message: string) => void = (m) => console.warn(m),
): Clock {
  let gap = 0;
  let warned = false;
  return {
    now: () => device() + gap,
    sync(serverMs) {
      if (!Number.isFinite(serverMs)) return;
      const next = serverMs - device();
      if (Math.abs(next) <= MAX_SKEW_MS) {
        gap = next;
        return;
      }
      if (warned) return;
      warned = true;
      warn(
        'The device clock is more than 10 minutes from the server clock; no correction applied.',
      );
    },
    skew: () => gap,
  };
}

/**
 * The server time in a response's `Date` header, or undefined when it is missing, unreadable, or
 * the answer came from a cache (an `Age` above 0 means the `Date` is old). A cross-origin
 * response only shows `Date` when the server lists it in `Access-Control-Expose-Headers`; without
 * that the header reads as missing and nothing changes.
 */
export function serverTimeOf(headers: Pick<Headers, 'get'>): number | undefined {
  const age = Number(headers.get('Age') ?? 0);
  if (!Number.isFinite(age) || age > 0) return undefined;
  const raw = headers.get('Date');
  const ms = raw === null ? Number.NaN : Date.parse(raw);
  return Number.isFinite(ms) ? ms : undefined;
}
