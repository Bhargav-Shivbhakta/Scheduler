import { expect, it } from 'vitest';
import { createEvent } from './create';
import { listDueForLock, lockDue } from './lock';
import {
  DAY,
  FakeDue,
  START,
  codeOf,
  host,
  isoOf,
  makeWorld,
  post,
  run,
  type World,
} from './testing.fakes';
import type { EventDoc } from './types';

async function scheduled(w: World) {
  return (await run(w, () => createEvent(host, post(), w.deps))).path;
}
const lock = (w: World, path: string) => run(w, () => lockDue(path, w.deps));
const domainTypes = (w: World) =>
  w.store.paths('orgs/orgA/domainEvents/').map((p) => w.store.at(p)?.['type']);

it('[R-EXM-004] locks a due event once: lockedAt set, status locked, slots opened, one event', async () => {
  const w = makeWorld();
  const path = await scheduled(w);
  w.clock = START - 7 * DAY;
  expect(await lock(w, path)).toEqual({ locked: true });
  expect(w.store.at<EventDoc>(path)).toMatchObject({
    status: 'locked',
    lockedAt: isoOf(w.clock),
    version: 2,
  });
  expect(w.slots.named('openSlots')).toHaveLength(1);
  expect(domainTypes(w).filter((t) => t === 'event.locked')).toHaveLength(1);
  expect(w.store.paths('orgs/orgA/audit/').map((p) => w.store.at(p)?.['action'])).toContain(
    'event.locked',
  );
});

it('[R-EXM-004] does nothing before the lock time', async () => {
  const w = makeWorld();
  const path = await scheduled(w);
  w.clock = START - 7 * DAY - 1;
  expect(await lock(w, path)).toEqual({ locked: false });
  expect(w.store.at<EventDoc>(path)).toMatchObject({ status: 'scheduled', lockedAt: null });
  expect(w.slots.named('openSlots')).toHaveLength(0);
});

it('[R-EXM-005] a second run never opens slots or writes events twice', async () => {
  const w = makeWorld();
  const path = await scheduled(w);
  w.clock = START - 6 * DAY;
  await lock(w, path);
  const lockedAt = w.store.at<EventDoc>(path)?.lockedAt;
  w.clock += HOURS(1);
  expect(await lock(w, path)).toEqual({ locked: false });
  expect(w.store.at<EventDoc>(path)?.lockedAt).toBe(lockedAt);
  expect(w.slots.named('openSlots')).toHaveLength(1);
  expect(domainTypes(w).filter((t) => t === 'event.locked')).toHaveLength(1);
});

it('[R-EXM-005] a run racing one that already wrote the lock event is refused and changes nothing', async () => {
  const w = makeWorld();
  const path = await scheduled(w);
  w.clock = START - 6 * DAY;
  w.store.seed(`orgs/orgA/domainEvents/lk_${path.split('/').at(-1)}`, { type: 'event.locked' });
  expect(await codeOf(lock(w, path))).toBe('ALREADY_EXISTS');
  expect(w.store.at<EventDoc>(path)).toMatchObject({ status: 'scheduled', lockedAt: null });
});

it('[R-EXM-003] if opening the slots fails, the event stays unlocked (same transaction)', async () => {
  const w = makeWorld();
  const path = await scheduled(w);
  w.clock = START - 6 * DAY;
  w.slots.failOn = 'openSlots';
  await expect(lock(w, path)).rejects.toThrow('slot port failed');
  expect(w.store.at<EventDoc>(path)).toMatchObject({ status: 'scheduled', lockedAt: null });
});

it('[R-EXM-011] a late job still marks the thresholds already passed', async () => {
  const w = makeWorld();
  const path = await scheduled(w);
  w.clock = START - 50 * HOURS(1);
  await lock(w, path);
  expect(w.store.at<EventDoc>(path)?.alertsSent).toEqual([72]);
});

it('skips a cancelled event and refuses a bad path or a missing event', async () => {
  const w = makeWorld();
  const path = await scheduled(w);
  w.store.seed(path, { ...w.store.at(path), status: 'cancelled' });
  w.clock = START - 6 * DAY;
  expect(await lock(w, path)).toEqual({ locked: false });
  expect(await codeOf(lock(w, 'orgs/orgA/units/u1/events/missing'))).toBe('INVALID_INPUT');
  expect(await codeOf(lock(w, 'orgs/orgA/units/u1/offerings/off1'))).toBe('INVALID_INPUT');
});

function HOURS(n: number): number {
  return n * 3_600_000;
}

const now = new Date(START);
it('returns the due event paths the port found', async () => {
  const port = new FakeDue();
  port.found = [{ path: 'orgs/orgA/units/u1/events/e1' }, { path: 'orgs/orgA/units/u2/events/e2' }];
  expect(await listDueForLock(port, now)).toEqual(port.found.map((f) => f.path));
  expect(await listDueForLock(port, now, 1)).toHaveLength(1);
});

it('refuses a path that is not an event, a bad time and a bad batch size', async () => {
  const port = new FakeDue();
  port.found = [{ path: 'orgs/orgA/people/p1' }];
  expect(await codeOf(listDueForLock(port, now))).toBe('INVALID_INPUT');
  expect(await codeOf(listDueForLock(port, new Date(Number.NaN)))).toBe('INVALID_INPUT');
  for (const n of [0, 201, 1.5])
    expect(await codeOf(listDueForLock(port, now, n))).toBe('INVALID_INPUT');
});

it('[R-EXM-004] the lock job fails when a slot is missing, and the event stays unlocked', async () => {
  const w = makeWorld();
  const path = await scheduled(w);
  w.store.docs.delete(`${path}/slots/s2`);
  w.clock = START - 6 * DAY;
  await expect(lock(w, path)).rejects.toThrow('slot s2 is missing');
  expect(w.store.at<EventDoc>(path)).toMatchObject({ status: 'scheduled', lockedAt: null });
  expect(w.slots.named('openSlots')[0]?.args[1]).toEqual(['s1', 's2']);
});
