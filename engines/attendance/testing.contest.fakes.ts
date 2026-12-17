import { contest, correct } from './contest';
import { recordNoCheckIn } from './no-check-in';
import { END, EVENT_PATH, MIN, checkinOf, ctxOf, makeWorld } from './testing.fakes';
import type { World } from './testing.fakes';

export const DAY = 24 * 60 * MIN;
export const RECORDED = END + 15 * MIN;
export const path = (pid = 'w1') => checkinOf(pid);

export async function missed(): Promise<World> {
  const w = makeWorld();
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
