/**
 * The check-in code's timing (PC-06, PC-07, PC-09), as pure steps so a fake clock can drive it.
 * The server's rotation is 60 s with 10 s of grace; a code is fetched 3 s before it ends and
 * swapped in exactly when it ends. A code is never shown dead: after the grace it is blanked.
 */
export const FETCH_LEAD_MS = 3_000;
export const GRACE_MS = 10_000;
/**
 * The server accepts a code until `validUntil` + 10 s by ITS clock. The screen stops showing it
 * 2 s sooner, so a device clock that runs a little slow never shows a code the server refuses.
 */
export const SAFETY_MS = 2_000;
export const RETRY_MS = 5_000;

export interface Code {
  readonly value: string;
  readonly qr: string;
  /** Server time (ms) when this code stops being the current one. */
  readonly validUntil: number;
}

export interface CodeState {
  readonly current?: Code;
  readonly next?: Code;
  readonly busy: boolean;
  readonly lastTryAt?: number;
}

export const START: CodeState = { busy: false };

export interface Context {
  readonly online: boolean;
  readonly visible: boolean;
}

export interface Step {
  readonly state: CodeState;
  readonly fetch: boolean;
}

/** The last instant a code may be shown: validUntil + grace − 2 s. */
export const shownUntil = (c: Code): number => c.validUntil + GRACE_MS - SAFETY_MS;

const live = (c: Code | undefined, now: number): c is Code =>
  c !== undefined && now < shownUntil(c);

/** One tick. Hidden or asleep: nothing is fetched and nothing is kept (PC-09). */
// @rule R-UX-061
export function advance(s: CodeState, now: number, ctx: Context): Step {
  if (!ctx.visible) return { state: { busy: false }, fetch: false };
  let { current, next } = s;
  if (current !== undefined && next !== undefined && now >= current.validUntil) {
    current = next;
    next = undefined;
  }
  if (!live(current, now)) current = undefined;
  const due =
    current === undefined || (next === undefined && now >= current.validUntil - FETCH_LEAD_MS);
  // The server answers with the code that is current when it is asked, so the fetch 3 s early
  // renews nothing; the one at the end of the code (or, after it, the next retry) gets the new one.
  const ended =
    current !== undefined && now >= current.validUntil && (s.lastTryAt ?? 0) < current.validUntil;
  const waited = s.lastTryAt === undefined || now - s.lastTryAt >= RETRY_MS || ended;
  const fetch = due && !s.busy && ctx.online && waited;
  const state: CodeState = {
    busy: s.busy || fetch,
    ...(current === undefined ? {} : { current }),
    ...(next === undefined ? {} : { next }),
    ...(fetch ? { lastTryAt: now } : s.lastTryAt === undefined ? {} : { lastTryAt: s.lastTryAt }),
  };
  return { state, fetch };
}

/** A code arrived: it is the current one, or the next one when the current is still good. */
export function received(s: CodeState, code: Code, now: number): CodeState {
  const base = { busy: false, ...(s.lastTryAt === undefined ? {} : { lastTryAt: s.lastTryAt }) };
  const held = live(s.current, now) ? s.current : undefined;
  // The same code again (asked before it ended) is not a new one.
  if (held !== undefined && code.validUntil <= held.validUntil) return { ...base, current: held };
  if (held !== undefined) return { ...base, current: held, next: code };
  return { ...base, current: code };
}

/** A refresh was refused or lost: try again after the wait. */
export const refused = (s: CodeState): CodeState => ({ ...s, busy: false });

/** "Refresh" was tapped: forget the last try so the next tick fetches at once. */
export const retryNow = (s: CodeState): CodeState => ({
  busy: false,
  ...(s.current === undefined ? {} : { current: s.current }),
  ...(s.next === undefined ? {} : { next: s.next }),
});

export type View =
  | {
      readonly kind: 'code';
      readonly code: Code;
      readonly seconds: number;
      readonly changing: boolean;
    }
  | { readonly kind: 'refreshing' }
  | { readonly kind: 'expired' };

export function viewOf(s: CodeState, now: number, everHad: boolean): View {
  const c = s.current;
  if (c !== undefined && now < shownUntil(c)) {
    const seconds = Math.max(0, Math.ceil((c.validUntil - now) / 1000));
    return { kind: 'code', code: c, seconds, changing: now >= c.validUntil };
  }
  if (s.busy || !everHad) return { kind: 'refreshing' };
  return { kind: 'expired' };
}

/** "4 8 2, 9 1 3": the PIN read digit by digit (R-UX-062). */
export const spoken = (value: string): string =>
  `${value.slice(0, 3).split('').join(' ')}, ${value.slice(3).split('').join(' ')}`;
