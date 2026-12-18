import { decideSubstitution } from './walk-in-decide';
import { requestSubstitute } from './walk-in-request';
import {
  EVENT_PATH,
  MIN,
  OPEN_ACCESS,
  START,
  UNIT_PATH,
  bookingOf,
  ctxOf,
  emptyBooking,
  eventDocs,
  ledgerOf,
  makeWorld,
} from './testing.fakes';
import type { World } from './testing.fakes';

export const host = ctxOf('h1', 'host');
/** The walk-in's own "not enrolled" yes for this course (P-42, R-EXM-044). */
export const CONFIRMATION = 'orgs/o1/people/w3/enrolmentConfirmations/off1__t1';
export const SUB = `${UNIT_PATH}/substitutions/e1_s1`;

/** Two assigned workers (w1, w2) and a walk-in w3 who holds no slot in the event. */
export function world(): World {
  const w = makeWorld();
  w.store.seedMember(`${UNIT_PATH}/memberships/w3`, {
    roles: ['worker'],
    workerAccess: OPEN_ACCESS,
    active: true,
    defaultGradingMinutesPerWeek: 600,
  });
  w.store.seed(ledgerOf('w3'), {
    allocatedByUnit: { u1: 600 },
    workMinutes: 0,
    entries: [],
    version: 1,
  });
  w.store.seed(bookingOf('w3'), emptyBooking([]));
  w.store.seed(CONFIRMATION, {
    offeringId: 'off1',
    termId: 't1',
    confirmedAt: new Date(START - 86_400_000).toISOString(),
    textVersion: 'enrol-v1',
    category: 'enrolmentConfirmation',
  });
  w.clock = START + 5 * MIN;
  return w;
}
export const body = (over: Record<string, unknown> = {}) => ({
  eventPath: EVENT_PATH,
  absentPersonId: 'w1',
  walkInPersonId: 'w3',
  attested: true,
  ...over,
});
export const request = (w: World, over: Record<string, unknown> = {}, who = host) =>
  requestSubstitute(who, body(over), w.deps);
export const decide = (w: World, d: unknown, absent: unknown, who = ctxOf('a1', 'unit_admin')) =>
  decideSubstitution(
    who,
    SUB,
    d,
    absent,
    d === 'approve' ? 'approve_covered' : 'decline_other',
    w.deps,
  );
export const types = (w: World) => eventDocs(w.store).map((e) => e['type']);
