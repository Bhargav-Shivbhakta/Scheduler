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

// @rule R-UX-052
export function createClock(device: () => number = Date.now): Clock {
  let gap = 0;
  return {
    now: () => device() + gap,
    sync(serverMs) {
      if (Number.isFinite(serverMs)) gap = serverMs - device();
    },
    skew: () => gap,
  };
}

/** The server time in a response's `Date` header, or undefined when it is missing or unreadable. */
export function serverTimeOf(headers: Pick<Headers, 'get'>): number | undefined {
  const raw = headers.get('Date');
  const ms = raw === null ? Number.NaN : Date.parse(raw);
  return Number.isFinite(ms) ? ms : undefined;
}
