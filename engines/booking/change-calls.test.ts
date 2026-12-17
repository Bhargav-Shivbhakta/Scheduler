import { describe, expect, it } from 'vitest';
import { matchesCatalog } from '../audit';
import { adminCancelEvent, adminUpdateEvent } from '../calendar';
import type { CalendarDeps } from '../calendar';
import { applyEventChange } from './change';
import { claimSlot } from './claim';
import { createBookingPort } from './busy-port';
import { createSlotPort } from './slot-port';
import {
  assignmentOf,
  bookingOf,
  codeOf,
  ctxOf,
  DAY,
  domainEventId,
  EVENT_PATH,
  eventDoc,
  iso,
  makeWorld,
  slotPath,
  START,
  trailDocs,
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
const apply = (w: World, version: unknown, id: unknown, path: unknown = EVENT_PATH) =>
  applyEventChange(path as string, version as number, {
    ...w.runtime,
    domainEventId: id as string,
  });

async function held(slots = 3) {
  const w = makeWorld(['w1', 'w2'], slots);
  await claimSlot(ctxOf('w1'), slotPath(1), w.runtime);
  await claimSlot(ctxOf('w2'), slotPath(2), w.runtime);
  return w;
}
const cancel = async (w: World) => {
  const { event } = await calendar(w, (d) =>
    adminCancelEvent(admin, EVENT_PATH, 'schedule_change', 3, d),
  );
  return { version: event.version, id: domainEventId(w.store, 'event.cancelling') };
};

describe('applyEventChange: stale and invalid calls', () => {
  it('does nothing for an old version, a settled event, or an event that is not being changed', async () => {
    const w = await held(2);
    const { version, id } = await cancel(w);
    expect((await apply(w, version - 1, id)).outcome).toBe('skipped');
    expect((await apply(w, version + 1, id)).outcome).toBe('skipped');
    const same = JSON.stringify([...w.store.docs]);
    w.store.seed(EVENT_PATH, eventDoc({ status: 'locked', version }));
    expect((await apply(w, version, id)).outcome).toBe('skipped');
    expect(w.store.at(slotPath(1))).toMatchObject({ state: 'assigned' });
    expect(same).toContain('"state":"assigned"');
  });

  it('stops without writing when the event changed again while slots were being checked', async () => {
    const w = await held(2);
    const { version, id } = await cancel(w);
    const real = w.runtime.transact.bind(w.runtime);
    let n = 0;
    w.runtime.transact = (fn) => {
      n += 1;
      if (n === 2) w.store.seed(EVENT_PATH, { ...w.store.at(EVENT_PATH), version: version + 1 });
      return real(fn);
    };
    const r = await apply(w, version, id);
    expect(r).toMatchObject({ outcome: 'skipped', released: 0 });
    expect(w.store.at(slotPath(1))).toMatchObject({ state: 'assigned' });
  });

  it('validates the path, the version and the domain event ID, and refuses bad stored events', async () => {
    const w = await held(2);
    const { version, id } = await cancel(w);
    expect(await codeOf(apply(w, version, id, 'orgs/o1/units/u1/events'))).toBe('INVALID_INPUT');
    expect(await codeOf(apply(w, 0, id))).toBe('INVALID_INPUT');
    expect(await codeOf(apply(w, 1.5, id))).toBe('INVALID_INPUT');
    expect(await codeOf(apply(w, version, ''))).toBe('INVALID_INPUT');
    expect(await codeOf(apply(w, version, 'nope'))).toBe('INVALID_INPUT');
    w.store.seed(EVENT_PATH, { status: 5 });
    expect(await codeOf(apply(w, version, id))).toBe('RECORD_INVALID');
    w.store.docs.delete(EVENT_PATH);
    expect(await codeOf(apply(w, version, id))).toBe('INVALID_INPUT');
  });
});

describe('applyEventChange: odd records (1/2)', () => {
  async function moved() {
    const w = await held(2);
    const patch = { startsAt: iso(START + DAY), endsAt: iso(START + DAY + 3_600_000) };
    const { event } = await calendar(w, (d) => adminUpdateEvent(admin, EVENT_PATH, patch, 3, d));
    return { w, version: event.version, id: domainEventId(w.store, 'event.changed') };
  }

  it('[R-EXM-018] [R-NOT-035] tells each assignee of a room-only change with slot.moved (P-44), and moves no hours', async () => {
    const w = await held(2);
    w.store.seed('orgs/o1/locations/r2', { name: 'r2' });
    const { event } = await calendar(w, (d) =>
      adminUpdateEvent(admin, EVENT_PATH, { locationIds: ['r2'] }, 3, d),
    );
    const r = await apply(w, event.version, domainEventId(w.store, 'event.changed'));
    expect(r).toMatchObject({ outcome: 'completed', kept: 2, moved: 0 });
    expect(w.store.at(bookingOf('w1'))).toMatchObject({
      assignments: [{ eventVersion: event.version }],
    });
    expect(w.store.at(slotPath(1))).toMatchObject({ locationIds: ['r2'] });
    const moved = trailDocs(w.store).events.filter((e) => e['type'] === 'slot.moved');
    expect(moved.every((e) => matchesCatalog('slot.moved', e['payload']))).toBe(true);
    expect(moved.map((e) => (e['payload'] as { personId: string }).personId).sort()).toEqual([
      'w1',
      'w2',
    ]);
  });

  it('[R-EXM-037] keeps a checked-in slot unchanged while the other moves', async () => {
    const { w, version, id } = await moved();
    w.store.seed(slotPath(1), { ...w.store.at(slotPath(1)), state: 'checked_in' });
    expect(await apply(w, version, id)).toMatchObject({ outcome: 'completed', moved: 1, kept: 1 });
    expect(w.store.at(slotPath(1))).toMatchObject({ state: 'checked_in' });
  });
});

describe('applyEventChange: odd records (2/2)', () => {
  async function moved() {
    const w = await held(2);
    const patch = { startsAt: iso(START + DAY), endsAt: iso(START + DAY + 3_600_000) };
    const { event } = await calendar(w, (d) => adminUpdateEvent(admin, EVENT_PATH, patch, 3, d));
    return { w, version: event.version, id: domainEventId(w.store, 'event.changed') };
  }

  it('refuses a taken slot with no assignee, and a booking record without the slot', async () => {
    const a = await moved();
    a.w.store.seed(assignmentOf(1), {
      assigneeId: null,
      hostIds: ['h1'],
      claimedAt: null,
      holdBy: null,
    });
    expect(await codeOf(apply(a.w, a.version, a.id))).toBe('RECORD_INVALID');
    const b = await moved();
    b.w.store.seed(bookingOf('w1'), { ...b.w.store.at(bookingOf('w1')), assignments: [] });
    expect(await codeOf(apply(b.w, b.version, b.id))).toBe('RECORD_INVALID');
    const c = await held(2);
    const x = await cancel(c);
    c.store.seed(bookingOf('w1'), { ...c.store.at(bookingOf('w1')), assignments: [] });
    expect(await codeOf(apply(c, x.version, x.id))).toBe('RECORD_INVALID');
  });

  it('refuses to finish when the domain event is missing, leaving the event changing', async () => {
    const { w, version } = await moved();
    expect(await codeOf(apply(w, version, 'ghost'))).not.toBe('OK');
    expect(w.store.at(EVENT_PATH)).toMatchObject({ status: 'changing' });
    expect(w.store.paths('orgs/o1/consumerMarks/')).toEqual([]);
  });
});
