import type { WindowDoc } from './window';
import { instantOf } from './validate';

/**
 * Whether a worker's own code check-in came after the event started (P-55, R-CHK-035). It is true
 * only when the check-in is after the start AND the host had shown the first code of the event
 * before the start, so a host who was late to show codes never makes a worker late. The event's
 * `firstCodeShownAt` is used, not the worker's own, because a worker who arrives late would have
 * their own code first shown late too, and lateness could never be recorded.
 *
 * A record only: no engine reads it for any decision (P-30, T-55, R-CHK-019), and a host,
 * correction or substitute record stores `null`, never a computed value (P-66 (2)).
 */
// @rule R-CHK-035
export function lateOf(window: WindowDoc, startsAt: number, at: number): boolean {
  const shown = instantOf(window.firstCodeShownAt);
  return at > startsAt && shown !== undefined && shown < startsAt;
}
