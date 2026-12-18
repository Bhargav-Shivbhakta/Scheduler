import { CONFIRM_WINDOW_MS } from './types';
import { iso } from './validate';
import { phaseOf } from './window';
import type { WindowDoc, WindowState } from './window';

/** `scheduled` is the state before the window opens; the stored states are the other three. */
export type WindowViewState = 'scheduled' | WindowState;

/**
 * What a window read returns (host contract §1, T-91). The state follows the clock, so the window
 * is `closed` the moment it ends without waiting for the close-out job; a stored `closed` or
 * `not_run` always wins. Nothing here names a person (Legal L19-11).
 */
export interface WindowFields {
  readonly opensAt: string;
  readonly closesAt: string;
  readonly extended: boolean;
  readonly state: WindowViewState;
  /** The exam end plus 24 real hours: the deadline to confirm or mark (never "the next day"). */
  readonly confirmBy: string;
  /** The first time any code was shown, for a host only, and only once one was shown. */
  readonly firstCodeShownAt?: string;
}

/** The same fields plus the server's clock (`attendance.window`, `attendance.extend`). */
export interface WindowView extends WindowFields {
  readonly serverNow: string;
}

// @rule R-API-052
export function stateOf(w: WindowDoc, now: number): WindowViewState {
  if (w.state !== 'open') return w.state;
  const phase = phaseOf(w, now);
  return phase === 'before' ? 'scheduled' : phase === 'open' ? 'open' : 'closed';
}

/** The window at `now`. `host` decides whether `firstCodeShownAt` is included. */
// @rule R-API-051
export function windowFields(
  w: WindowDoc,
  endsAt: number,
  now: number,
  host: boolean,
): WindowFields {
  return {
    opensAt: w.opensAt,
    closesAt: w.closesAt,
    extended: w.extended,
    state: stateOf(w, now),
    confirmBy: iso(endsAt + CONFIRM_WINDOW_MS),
    ...(host && w.firstCodeShownAt !== null ? { firstCodeShownAt: w.firstCodeShownAt } : {}),
  };
}

export const viewOf = (w: WindowDoc, endsAt: number, now: number, host: boolean): WindowView => ({
  ...windowFields(w, endsAt, now, host),
  serverNow: iso(now),
});
