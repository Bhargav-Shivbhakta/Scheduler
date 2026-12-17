import { describe, expect, it } from 'vitest';
import { adminUpdateEvent } from '../calendar';
import type { CalendarDeps } from '../calendar';
import { applyEventChange } from './change';
import { claimSlot } from './claim';
import { createBookingPort } from './busy-port';
import { createSlotPort } from './slot-port';
import {
  bookingOf,
  ctxOf,
  DAY,
  domainEventId,
  EVENT_PATH,
  iso,
  ledgerOf,
  makeWorld,
  NOW,
  slotPath,
  START,
  trailDocs,
  UNIT_PATH,
} from './testing.fakes';
import type { World } from './testing.fakes';

const admin = ctxOf('a1', 'unit_admin');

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
const actions = (w: World) => trailDocs(w.store).audit.map((a) => a['action']);

describe('applyEventChange: a moved event (1/2)', () => {
  it('[R-EXM-018] keeps both workers, recomputes credit minutes and finishes the change', async () => {
    const { w, version, eventId } = await moved(DAY, 90);
    const r = await apply(w, version, eventId());
    expect(r).toMatchObject({ outcome: 'completed', released: 0, moved: 2, kept: 0 });
    expect(booking(w, 'w1')?.assignments[0]).toMatchObject({
      minutes: 120,
      startsAt: START + DAY,
      eventVersion: version,
    });
    expect(ledger(w, 'w1', '2027-W10')?.workMinutes).toBe(120);
    expect(w.store.at(slotPath(1))).toMatchObject({ state: 'assigned', creditMinutes: 120 });
    expect(w.store.at(EVENT_PATH)).toMatchObject({ status: 'locked', version: version + 1 });
    expect(w.store.paths('orgs/o1/consumerMarks/')).toHaveLength(1);
    expect(actions(w)).toContain('slot.moved');
  });

  it('[R-EXM-018] moves the hours to the right week when the event moves to another week', async () => {
    const { w, version, eventId } = await moved(7 * DAY);
    await apply(w, version, eventId());
    expect(ledger(w, 'w1', '2027-W10')).toMatchObject({ workMinutes: 0, entries: [] });
    expect(ledger(w, 'w1', '2027-W11')).toMatchObject({
      workMinutes: 90,
      entries: [{ slotPath: slotPath(1), minutes: 90 }],
    });
    expect(ledger(w, 'w2', '2027-W11')?.workMinutes).toBe(90);
  });

  it('[R-EXM-018] running the consumer again does nothing twice', async () => {
    const { w, version, eventId } = await moved(7 * DAY);
    const id = eventId();
    await apply(w, version, id);
    const before = JSON.stringify([...w.store.docs]);
    const again = await apply(w, version, id);
    expect(again).toMatchObject({ outcome: 'skipped', released: 0, moved: 0, kept: 0 });
    expect(JSON.stringify([...w.store.docs])).toBe(before);
  });
});

describe('applyEventChange: a moved event (2/2)', () => {
  it('[R-EXM-018] a crash half way is finished by the next run without repeating the first worker', async () => {
    const { w, version, eventId } = await moved(7 * DAY);
    const id = eventId();
    let n = 0;
    const real = w.runtime.transact.bind(w.runtime);
    w.runtime.transact = (fn) => {
      n += 1;
      return n === 3 ? Promise.reject(new Error('process died')) : real(fn);
    };
    await expect(apply(w, version, id)).rejects.toThrow('process died');
    expect(booking(w, 'w1')?.assignments[0]?.eventVersion).toBe(version);
    expect(booking(w, 'w2')?.assignments[0]?.eventVersion).toBe(3);
    w.runtime.transact = real;
    const r = await apply(w, version, id);
    expect(r).toMatchObject({ outcome: 'completed', moved: 1, kept: 0 });
    expect(actions(w).filter((a) => a === 'slot.moved')).toHaveLength(2);
    expect(ledger(w, 'w1', '2027-W11')?.workMinutes).toBe(90);
  });

  it('[R-DRP-013] records the notice given and never counts an admin change as a drop or a late drop', async () => {
    const { w, version, eventId } = await moved(7 * DAY);
    await apply(w, version, eventId());
    const move = trailDocs(w.store).audit.find((a) => a['action'] === 'slot.moved');
    expect(move?.['after']).toMatchObject({ noticeMinutes: Math.floor((START - NOW) / 60_000) });
    expect(w.store.paths(`${UNIT_PATH}/drops/`)).toEqual([]);
  });
});
