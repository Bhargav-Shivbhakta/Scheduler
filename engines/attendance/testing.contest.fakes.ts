import { contest, correct } from './contest';
import { recordNoCheckIn } from './no-check-in';
import { CLOSES, EVENT_PATH, MIN, checkinOf, ctxOf, makeWorld, markRan } from './testing.fakes';
import type { World } from './testing.fakes';

export const DAY = 24 * 60 * MIN;
/** Check-in closes 10 minutes after the start; the close-out records the missing check-in then. */
export const RECORDED = CLOSES;
export const path = (pid = 'w1') => checkinOf(pid);

export async function missed(): Promise<World> {
  const w = makeWorld();
  // A code was shown, so check-in ran and w1's missing check-in is a no-show (P-57).
  markRan(w);
  w.clock = RECORDED;
  await recordNoCheckIn(w.runtime, EVENT_PATH, 'w1');
  w.clock = RECORDED + DAY;
  return w;
}
export const ask = (w: World, reason: unknown = 'was_present', who = ctxOf('w1')) =>
  contest(who, path(), reason, w.deps);
export const decide = (
  w: World,
  outcome: unknown = 'present',
  reason: unknown = 'host_statement',
  who = ctxOf('a1', 'unit_admin'),
) => correct(who, path(), outcome, reason, w.deps);
