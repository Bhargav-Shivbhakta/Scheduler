import { expect, it } from 'vitest';
import { adminUpdateEvent } from '../calendar';
import type { CalendarDeps } from '../calendar';
import { consumeDomainEvent } from '../notifications';
import { applyEventChange } from './change';
import { claimSlot } from './claim';
import { createBookingPort } from './busy-port';
import { createSlotPort } from './slot-port';
import { ctxOf, domainEventId, EVENT_PATH, makeWorld, slotPath } from './testing.fakes';
import type { World } from './testing.fakes';

/**
 * P-44 end to end with the REAL emitters: Booking and Calendar write the domain events, and the
 * Notifications consumer reads exactly those documents (nothing is faked upstream).
 */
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

async function roomOnlyChange() {
  const w = makeWorld(['w1', 'w2'], 3);
  await claimSlot(ctxOf('w1'), slotPath(1), w.runtime);
  await claimSlot(ctxOf('w2'), slotPath(2), w.runtime);
  w.store.seed('orgs/o1/locations/r2', { name: 'r2' });
  const { event } = await calendar(w, (d) =>
    adminUpdateEvent(admin, EVENT_PATH, { locationIds: ['r2'] }, 3, d),
  );
  const id = domainEventId(w.store, 'event.changed');
  await applyEventChange(EVENT_PATH, event.version, { ...w.runtime, domainEventId: id });
  return w;
}

const consumeAll = async (w: World) => {
  const log: string[] = [];
  const deps = {
    now: () => new Date(w.clock),
    newId: () => `n${String(log.length)}`,
    run: <T>(fn: (tx: never) => Promise<T>) => w.runtime.transact((s) => fn(s.tx as never)),
    directory: {
      hostsOf: () => Promise.resolve(['h1']),
      adminsOf: () => Promise.resolve(['a1']),
      startOf: () => Promise.resolve(new Date(w.clock + 3 * 86_400_000).toISOString()),
      emailOf: () => Promise.resolve(null),
    },
    log: (m: string) => void log.push(m),
  };
  for (const path of w.store.paths('orgs/o1/domainEvents/'))
    await consumeDomainEvent(deps as never, 'o1', path.split('/').pop() as string);
  return log;
};

it('[R-NOT-023] a room-only change tells each assignee and the host, and re-offers the open slot once, from the real events', async () => {
  const w = await roomOnlyChange();
  const types = w.store.paths('orgs/o1/domainEvents/').map((p) => w.store.at(p)?.['type']);
  expect(types).toEqual(expect.arrayContaining(['event.changed', 'slot.moved', 'slot.reopened']));
  await consumeAll(w);
  const outbox = w.store
    .paths('orgs/o1/outbox/')
    .map((p) => p.split('/').pop() as string)
    .sort();
  expect(outbox.filter((m) => m.includes('shift_changed'))).toHaveLength(2);
  expect(outbox.some((m) => m.endsWith('shift_changed_w1'))).toBe(true);
  expect(outbox.some((m) => m.endsWith('shift_changed_w2'))).toBe(true);
  expect(outbox.some((m) => m.endsWith('host_event_changed_h1'))).toBe(true);
  const jobs = w.store.paths('orgs/o1/notificationJobs/');
  expect(jobs).toHaveLength(1);
  expect(w.store.at(jobs[0] as string)).toMatchObject({
    kind: 'slot_reopened',
    audience: 'eligible',
  });
});
