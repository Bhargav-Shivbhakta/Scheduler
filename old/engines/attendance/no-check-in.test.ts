import { describe, expect, it } from 'vitest';
import { checkIn } from './check-in';
import { codeFor, windowOf } from './code';
import { recordNoCheckIn } from './no-check-in';
import {
  CLOSES,
  END,
  EVENT_PATH,
  KEY_A,
  MIN,
  START,
  auditDocs,
  checkinOf,
  codeOf,
  ctxOf,
  eventDocs,
  iso,
  ledgerOf,
  makeWorld,
  markRan,
  slotPath,
} from './testing.fakes';
import type { World } from './testing.fakes';

const AFTER = CLOSES;
const record = (w: World, pid = 'w1') => recordNoCheckIn(w.runtime, EVENT_PATH, pid);

describe('recordNoCheckIn', () => {
  it('[R-CHK-033] when check-in has closed after it ran, a worker with no check-in is recorded once, with an event for the notice and the minutes out of the week', async () => {
    const w = makeWorld();
    markRan(w);
    w.clock = AFTER;
    expect(await record(w)).toBe('recorded');
    expect(w.store.at(ledgerOf('w1'))).toMatchObject({
      workMinutes: 0,
      entries: [{ minutes: 60, excluded: 'no_show' }],
    });
    expect(w.store.at(slotPath(1))).toMatchObject({ state: 'no_show', updatedBy: 'system' });
    expect(w.store.at(checkinOf('w1'))).toMatchObject({
      status: 'no_check_in',
      method: null,
      at: iso(AFTER),
      hostConfirmedAt: null,
      contest: null,
    });
    expect(eventDocs(w.store)).toMatchObject([
      {
        type: 'attendance.noShow',
        payload: {
          personId: 'w1',
          path: checkinOf('w1'),
          eventPath: EVENT_PATH,
          confirmUntil: iso(END + 24 * 60 * MIN),
          contestUntil: iso(AFTER + 21 * 24 * 60 * MIN),
        },
      },
    ]);
    expect(auditDocs(w.store).map((a) => a['action'])).toEqual([
      'ledger.workExcluded',
      'attendance.noShow',
    ]);
    expect(auditDocs(w.store).at(-1)).toMatchObject({ actorId: 'system', subjectIds: ['w1'] });
  });
});

describe('recordNoCheckIn (2)', () => {
  it('[R-CHK-033] a rerun, a retry or a sweep after a crash records nothing twice', async () => {
    const w = makeWorld();
    markRan(w);
    w.clock = AFTER;
    await record(w);
    const before = [...w.store.docs.entries()].length;
    expect(await record(w)).toBe('skipped');
    w.clock += 10 * MIN;
    expect(await record(w)).toBe('skipped');
    expect(w.store.docs.size).toBe(before);
    expect(eventDocs(w.store)).toHaveLength(1);
    expect(w.store.at(slotPath(1))?.['version']).toBe(3);
  });

  it('[R-CHK-033] not before check-in closes (the exact boundary counts)', async () => {
    const w = makeWorld();
    markRan(w);
    w.clock = AFTER - 1;
    expect(await record(w)).toBe('skipped');
    expect(w.store.at(slotPath(1))?.['state']).toBe('assigned');
    w.clock = AFTER;
    expect(await record(w)).toBe('recorded');
  });

  it('[R-CHK-033] a worker who checked in, or was marked present by the host, is never recorded', async () => {
    const w = makeWorld();
    w.clock = START;
    markRan(w);
    await checkIn(ctxOf('w1'), EVENT_PATH, codeFor(KEY_A, 'e1', 'w1', windowOf(w.clock)), w.deps);
    w.clock = AFTER;
    expect(await record(w)).toBe('skipped');
    expect(w.store.at(slotPath(1))?.['state']).toBe('checked_in');
    expect(w.store.at(checkinOf('w1'))?.['status']).toBe('present');
  });
});

describe('recordNoCheckIn (3)', () => {
  it('[R-CHK-033] a worker with no slot or no booking record is stuck; a slot that is not assigned (cancelled) is skipped', async () => {
    const w = makeWorld();
    w.clock = AFTER;
    expect(await record(w, 'w9')).toBe('stuck');
    w.store.seed('orgs/o1/people/w9/booking/t1', { ...w.store.at('orgs/o1/people/w1/booking/t1') });
    expect(await record(w, 'w9')).toBe('stuck');
    w.store.seed(slotPath(2), { ...w.store.at(slotPath(2)), state: 'cancelled' });
    expect(await record(w, 'w2')).toBe('skipped');
    expect(w.store.at(slotPath(2))?.['state']).toBe('cancelled');
  });
});

describe('recordNoCheckIn (4)', () => {
  it("keeps the host's first-view time from a pending record, and refuses a bad ID", async () => {
    const w = makeWorld();
    markRan(w);
    w.store.seed(checkinOf('w1'), {
      eventId: 'e1',
      personId: 'w1',
      unitId: 'u1',
      hostIds: ['h1'],
      status: 'pending',
      method: null,
      at: null,
      hostConfirmedAt: null,
      confirmedBy: null,
      reasonCode: null,
      firstCodeShownAt: iso(START - MIN),
      contest: null,
      correction: null,
      updatedAt: iso(START - MIN),
      updatedBy: 'system',
    });
    w.clock = AFTER;
    await record(w);
    expect(w.store.at(checkinOf('w1'))).toMatchObject({
      status: 'no_check_in',
      firstCodeShownAt: iso(START - MIN),
    });
    expect(await codeOf(record(w, '../x'))).toBe('INVALID_INPUT');
    expect(await codeOf(recordNoCheckIn(w.runtime, 'orgs/o1', 'w1'))).toBe('INVALID_INPUT');
  });
});
