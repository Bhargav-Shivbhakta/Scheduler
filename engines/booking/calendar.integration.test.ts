import { describe, expect, it } from 'vitest';
import { addBusyBlock, createEvent, lockDue } from '../calendar';
import type { CalendarDeps } from '../calendar';
import { DEFAULT_UNIT_POLICY } from '../rules';
import { claimSlot } from './claim';
import { createBookingPort } from './busy-port';
import { createSlotPort } from './slot-port';
import {
  bookingOf,
  codeOf,
  ctxOf,
  DAY,
  errorOf,
  iso,
  makeWorld,
  personOf,
  START,
  UNIT_PATH,
} from './testing.fakes';
import type { World } from './testing.fakes';

const host = ctxOf('h1', 'host');
const OFFERING = `${UNIT_PATH}/offerings/off1`;
const LATER = START + 7 * DAY;

function calendarWorld(): World {
  const w = makeWorld(['w1']);
  w.store.seed(`${UNIT_PATH}/policies/current`, { ...DEFAULT_UNIT_POLICY, checkInWindow: 15 });
  w.store.seed('orgs/o1/locations/r1', { name: 'r1' });
  return w;
}

/** One transaction of the fake store with Calendar's deps wired to the REAL Booking ports. */
const calendar = <T>(w: World, fn: (d: CalendarDeps) => Promise<T>) =>
  w.runtime.transact((s) =>
    fn({
      tx: s.tx,
      auditTx: s.auditTx,
      now: s.now,
      newId: s.newId,
      slots: createSlotPort(s.now),
      bookings: createBookingPort(s.now),
    }),
  );

const post = (extra = 1) => ({
  offeringPath: OFFERING,
  kind: 'midterm',
  startsAt: iso(LATER),
  endsAt: iso(LATER + 3_600_000),
  locationIds: ['r1'],
  inPerson: true,
  extraSlots: extra,
});
const slotsOf = (w: World, eventPath: string) => w.store.paths(`${eventPath}/slots/`);

describe('Calendar with the real Booking ports (1/2)', () => {
  it('[R-STF-010] [R-EXM-003] posting creates one closed slot per required slot; locking opens them together', async () => {
    const w = calendarWorld();
    w.clock = START - 20 * DAY;
    const { path } = await calendar(w, (d) => createEvent(host, post(1), d));
    const slots = slotsOf(w, path);
    expect(slots).toHaveLength(3);
    expect(slots.map((p) => w.store.at<{ state: string }>(p)?.state)).toEqual([
      'closed',
      'closed',
      'closed',
    ]);
    expect(await codeOf(claimSlot(ctxOf('w1'), slots[0] as string, w.runtime))).toBe(
      'EVENT_NOT_LOCKED',
    );
    w.clock = LATER - 7 * DAY;
    expect(await calendar(w, (d) => lockDue(path, d))).toEqual({ locked: true });
    expect(slots.map((p) => w.store.at<{ state: string }>(p)?.state)).toEqual([
      'open',
      'open',
      'open',
    ]);
    expect(await codeOf(claimSlot(ctxOf('w1'), slots[0] as string, w.runtime))).toBe('OK');
    expect(await calendar(w, (d) => lockDue(path, d))).toEqual({ locked: false });
    expect(slots.filter((p) => w.store.at<{ state: string }>(p)?.state === 'open')).toHaveLength(2);
  });

  it('[R-EXM-003] a short-notice post creates its slots already open in the posting transaction', async () => {
    const w = calendarWorld();
    w.clock = START + 3 * DAY;
    const { path, event } = await calendar(w, (d) => createEvent(host, post(0), d));
    expect(event).toMatchObject({ shortNotice: true, status: 'locked' });
    const slots = slotsOf(w, path);
    expect(slots.map((p) => w.store.at<{ state: string }>(p)?.state)).toEqual(['open', 'open']);
    expect(await codeOf(claimSlot(ctxOf('w1'), slots[0] as string, w.runtime))).toBe('OK');
  });
});

describe('Calendar with the real Booking ports (2/2)', () => {
  it('[R-CLM-023] a busy block over a held slot is saved with a warning naming the slot', async () => {
    const w = calendarWorld();
    const held = `${UNIT_PATH}/events/e1/slots/s1`;
    await claimSlot(ctxOf('w1'), held, w.runtime);
    const wed = { kind: 'weekly', isoWeekday: 3, startMinute: 600, endMinute: 630 };
    const hit = await calendar(w, (d) =>
      addBusyBlock(ctxOf('w1'), { personPath: personOf('w1'), pattern: wed }, d),
    );
    expect(hit.warning).toEqual({ slotPaths: [held] });
    expect(w.store.paths(`${personOf('w1')}/busyBlocks/`)).toHaveLength(1);
    expect(w.store.at(bookingOf('w1'))).toMatchObject({ busyIntervals: [wed] });
    const miss = await calendar(w, (d) =>
      addBusyBlock(
        ctxOf('w1'),
        { personPath: personOf('w1'), pattern: { ...wed, isoWeekday: 5 } },
        d,
      ),
    );
    expect(miss.warning).toBeNull();
  });

  it('a saved busy block blocks later claims it overlaps', async () => {
    const w = calendarWorld();
    const wed = { kind: 'weekly', isoWeekday: 3, startMinute: 590, endMinute: 660 };
    await calendar(w, (d) =>
      addBusyBlock(ctxOf('w1'), { personPath: personOf('w1'), pattern: wed }, d),
    );
    const e = await errorOf(claimSlot(ctxOf('w1'), `${UNIT_PATH}/events/e1/slots/s1`, w.runtime));
    expect(e).toMatchObject({ code: 'NOT_ELIGIBLE', reason: 'TIME_CONFLICT' });
  });
});
