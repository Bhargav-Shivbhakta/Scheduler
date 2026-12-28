import { matchesCatalog } from '../audit';
import { describe, expect, it } from 'vitest';
import { adminUpdateEvent } from '../calendar';
import type { CalendarDeps } from '../calendar';
import { applyEventChange } from './change';
import { claimSlot } from './claim';
import { createBookingPort } from './busy-port';
import { createSlotPort } from './slot-port';
import {
  assignmentOf,
  bookingOf,
  ctxOf,
  DAY,
  domainEventId,
  EVENT_PATH,
  iso,
  ledgerOf,
  makeWorld,
  seedEvent,
  slotPath,
  START,
  trailDocs,
  UNIT_PATH,
} from './testing.fakes';
import type { World } from './testing.fakes';

const admin = ctxOf('a1', 'unit_admin');
const HOUR = 3_600_000;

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

/** Two workers each hold one slot of e1; then an admin moves the event by `byMs` (1 hour long). */
async function moved(byMs: number, minutes = 60) {
  const w = makeWorld(['w1', 'w2'], 2);
  await claimSlot(ctxOf('w1'), slotPath(1), w.runtime);
  await claimSlot(ctxOf('w2'), slotPath(2), w.runtime);
  const patch = { startsAt: iso(START + byMs), endsAt: iso(START + byMs + minutes * 60_000) };
  const { event } = await calendar(w, (d) => adminUpdateEvent(admin, EVENT_PATH, patch, 3, d));
  return { w, version: event.version, eventId: () => domainEventId(w.store, 'event.changed') };
}
const apply = (w: World, version: number, id: string) =>
  applyEventChange(EVENT_PATH, version, { ...w.runtime, domainEventId: id });
const ledger = (w: World, pid: string, week: string) =>
  w.store.at<{ workMinutes: number; entries: { slotPath: string; minutes: number }[] }>(
    ledgerOf(pid, week),
  );
const booking = (w: World, pid: string) =>
  w.store.at<{
    assignments: { slotPath: string; minutes: number; startsAt: number; eventVersion: number }[];
  }>(bookingOf(pid));

describe('applyEventChange: releases (1/3)', () => {
  it('[R-EXM-018] releases a worker whose new time conflicts with another assignment, keeps the other', async () => {
    const { w, version, eventId } = await (async () => {
      const w = makeWorld(['w1', 'w2'], 2);
      seedEvent(w.store, 'e2', START + DAY);
      await claimSlot(ctxOf('w1'), slotPath(1), w.runtime);
      await claimSlot(ctxOf('w2'), slotPath(2), w.runtime);
      await claimSlot(ctxOf('w1'), slotPath(1, 'e2'), w.runtime);
      const patch = { startsAt: iso(START + DAY), endsAt: iso(START + DAY + HOUR) };
      const { event } = await calendar(w, (d) => adminUpdateEvent(admin, EVENT_PATH, patch, 3, d));
      return { w, version: event.version, eventId: () => domainEventId(w.store, 'event.changed') };
    })();
    const r = await apply(w, version, eventId());
    expect(r).toMatchObject({ outcome: 'completed', released: 1, moved: 1 });
    expect(w.store.at(slotPath(1))).toMatchObject({ state: 'open' });
    expect(w.store.at(assignmentOf(1))).toMatchObject({ assigneeId: null });
    expect(booking(w, 'w1')?.assignments.map((a) => a.slotPath)).toEqual([slotPath(1, 'e2')]);
    expect(ledger(w, 'w1', '2027-W10')?.entries.map((e) => e.slotPath)).toEqual([
      slotPath(1, 'e2'),
    ]);
    const out = trailDocs(w.store).audit.find((a) => a['action'] === 'slot.unassigned');
    expect(out).toMatchObject({ reason: 'time_conflict', subjectIds: ['w1'] });
    expect(w.store.paths(`${UNIT_PATH}/drops/`)).toEqual([]);
    expect(trailDocs(w.store).events.map((e) => e['type'])).toContain('slot.unassigned');
    const ev = trailDocs(w.store).events.find((e) => e['type'] === 'slot.unassigned');
    expect(ev?.['payload']).toMatchObject({ reason: 'time_conflict' });
    expect(matchesCatalog('slot.unassigned', ev?.['payload'])).toBe(true);
  });
});

describe('applyEventChange: releases (2/3) (1/2)', () => {
  it('[R-EXM-018] releases a worker whose new week would pass the hard limit, with an hours reason', async () => {
    const { w, version, eventId } = await moved(7 * DAY);
    w.store.seed(ledgerOf('w1', '2027-W11'), {
      allocatedByUnit: { u1: 0 },
      workMinutes: 1140,
      version: 1,
      entries: [{ slotPath: `${UNIT_PATH}/events/e0/slots/s1`, unitId: 'u1', minutes: 1140 }],
    });
    const r = await apply(w, version, eventId());
    expect(r).toMatchObject({ released: 1, moved: 1 });
    const out = trailDocs(w.store).audit.find((a) => a['action'] === 'slot.unassigned');
    expect(out).toMatchObject({ reason: 'hours_limit' });
    expect(ledger(w, 'w1', '2027-W11')?.workMinutes).toBe(1140);
    expect(ledger(w, 'w1', '2027-W10')?.workMinutes).toBe(0);
  });

  it('[R-EXM-018] releases a worker who would need an over-limit request in the new week', async () => {
    const { w, version, eventId } = await moved(7 * DAY);
    w.store.seedMember(`${UNIT_PATH}/memberships/w2`, {
      roles: ['worker'],
      workerAccess: {
        startsAt: '2020-01-01T00:00:00.000Z',
        endsAt: '2099-01-01T00:00:00.000Z',
        kind: 'term',
        termIds: [],
        setBy: 'import',
        noticeSentFor: null,
      },
      active: true,
      defaultGradingMinutesPerWeek: 1150,
    });
    const r = await apply(w, version, eventId());
    expect(r).toMatchObject({ released: 1, moved: 1 });
    expect(w.store.at(assignmentOf(2))).toMatchObject({ assigneeId: null });
  });
});

describe('applyEventChange: releases (2/3) (2/2)', () => {
  it('releases a worker who is no longer an active member, with a fixed reason', async () => {
    const { w, version, eventId } = await moved(DAY);
    w.store.seedMember(`${UNIT_PATH}/memberships/w1`, {
      roles: ['worker'],
      workerAccess: {
        startsAt: '2020-01-01T00:00:00.000Z',
        endsAt: '2099-01-01T00:00:00.000Z',
        kind: 'term',
        termIds: [],
        setBy: 'import',
        noticeSentFor: null,
      },
      active: false,
      defaultGradingMinutesPerWeek: 600,
    });
    const r = await apply(w, version, eventId());
    expect(r).toMatchObject({ released: 1, moved: 1 });
    const out = trailDocs(w.store).audit.find((a) => a['action'] === 'slot.unassigned');
    expect(out).toMatchObject({ reason: 'eligibility_lost' });
  });
});

describe('applyEventChange: releases (3/3)', () => {
  it('never releases anyone once the event has started, but still moves their hours', async () => {
    const { w, version, eventId } = await moved(7 * DAY);
    w.store.seedMember(`${UNIT_PATH}/memberships/w1`, {
      roles: ['worker'],
      workerAccess: {
        startsAt: '2020-01-01T00:00:00.000Z',
        endsAt: '2099-01-01T00:00:00.000Z',
        kind: 'term',
        termIds: [],
        setBy: 'import',
        noticeSentFor: null,
      },
      active: false,
      defaultGradingMinutesPerWeek: 600,
    });
    w.clock = START + 7 * DAY + 60_000;
    const r = await apply(w, version, eventId());
    expect(r).toMatchObject({ released: 0, moved: 2 });
    expect(ledger(w, 'w1', '2027-W11')?.workMinutes).toBe(90);
  });
});
