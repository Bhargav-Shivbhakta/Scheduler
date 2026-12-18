import { expect, it } from 'vitest';
import { checkIn } from './check-in';
import { codeFor, windowOf } from './code';
import {
  EVENT_PATH,
  END,
  KEY_A,
  MIN,
  START,
  codeOf,
  ctxOf,
  iso,
  makeWorld,
  slotPath,
} from './testing.fakes';
import type { World } from './testing.fakes';

const goodCode = (w: World, pid = 'w1', offset = 0) =>
  codeFor(KEY_A, 'e1', pid, windowOf(w.clock) + offset);
const go = (w: World, code: unknown, who = ctxOf('w1')) => checkIn(who, EVENT_PATH, code, w.deps);

it('[R-CHK-030] exact boundaries: 1 ms before the opening is refused, the opening is accepted, 1 ms before the close is accepted, the close is refused', async () => {
  for (const [clock, code] of [
    [START - 15 * MIN - 1, 'CHECKIN_NOT_OPEN'],
    [START - 15 * MIN, 'OK'],
    [START + 10 * MIN - 1, 'OK'],
    [START + 10 * MIN, 'CHECKIN_CLOSED'],
    [END, 'CHECKIN_CLOSED'],
  ] as const) {
    const w = makeWorld();
    w.clock = clock;
    expect(await codeOf(go(w, goodCode(w))), `at ${clock - START}`).toBe(code);
  }
});

it('[R-CHK-030] a 5-minute event closes at its end and a window that is not 15 minutes is refused', async () => {
  const w = makeWorld();
  w.store.seed(EVENT_PATH, { ...w.store.at(EVENT_PATH), endsAt: iso(START + 5 * MIN) });
  w.clock = START + 5 * MIN - 1;
  expect(await codeOf(go(w, goodCode(w)))).toBe('OK');
  const v = makeWorld();
  v.store.seed(EVENT_PATH, { ...v.store.at(EVENT_PATH), endsAt: iso(START + 5 * MIN) });
  v.clock = START + 5 * MIN;
  expect(await codeOf(go(v, goodCode(v)))).toBe('CHECKIN_CLOSED');
  const x = makeWorld();
  x.store.seed('orgs/o1/units/u1/policies/current', { checkInWindow: 30 });
  expect(await codeOf(go(x, goodCode(x)))).toBe('RECORD_INVALID');
});

it.each([
  ['the spring DST change (2027-03-14, 02:00 does not exist)', Date.UTC(2027, 2, 14, 10, 5)],
  [
    'the autumn DST change (2027-11-07: it opens at 01:40 PDT and closes at 01:05 PST, past the 02:00 PDT change)',
    Date.UTC(2027, 10, 7, 8, 55),
  ],
  ['an event that crosses local midnight', Date.UTC(2027, 2, 11, 7, 50)],
])('[R-CHK-030] the window is elapsed time, so it holds on %s', async (_name, start) => {
  for (const [offset, want] of [
    [-15 * MIN - 1, 'CHECKIN_NOT_OPEN'],
    [-15 * MIN, 'OK'],
    [10 * MIN - 1, 'OK'],
    [10 * MIN, 'CHECKIN_CLOSED'],
  ] as const) {
    const w = makeWorld();
    w.store.seed(EVENT_PATH, {
      ...w.store.at(EVENT_PATH),
      startsAt: iso(start),
      endsAt: iso(start + 60 * MIN),
    });
    for (const n of [1, 2])
      w.store.seed(slotPath(n), {
        ...w.store.at(slotPath(n)),
        startsAt: iso(start),
        endsAt: iso(start + 60 * MIN),
        checkInClosesAt: iso(start + 10 * MIN),
      });
    w.clock = start + offset;
    expect(await codeOf(go(w, goodCode(w))), `${offset}`).toBe(want);
  }
});

it('[R-CHK-030] the server clock decides: a device that claims another time changes nothing', async () => {
  const w = makeWorld();
  w.clock = START + 10 * MIN;
  const stale = goodCode(w);
  // The worker's phone says it is 5 minutes earlier, but the server time is the close.
  expect(await codeOf(go(w, stale))).toBe('CHECKIN_CLOSED');
});
