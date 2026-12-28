import { expect, it } from 'vitest';
import { adminCancelEvent, adminUpdateEvent } from './admin';
import { createEvent } from './create';
import { lockDue } from './lock';
import { cancelEvent, updateEvent } from './update';
import {
  DAY,
  START,
  admin,
  codeOf,
  host,
  isoOf,
  makeWorld,
  otherHost,
  post,
  run,
  worker,
  type World,
} from './testing.fakes';
import type { EventDoc } from './types';

const MIN = 60_000;

/** A posted event that the job has locked (version 2). */
async function locked(w: World) {
  const { path } = await run(w, () => createEvent(host, post(), w.deps));
  w.clock = START - 6 * DAY;
  await run(w, () => lockDue(path, w.deps));
  return path;
}
const change = (w: World, path: string, patch: unknown, version: unknown = 2, who = admin) =>
  run(w, () => adminUpdateEvent(who, path, patch, version, w.deps));
const shift = { startsAt: isoOf(START + DAY), endsAt: isoOf(START + DAY + 100 * MIN) };

it('[R-EXM-014] a host edit or cancel of a locked event is EVENT_LOCKED', async () => {
  const w = makeWorld();
  const path = await locked(w);
  expect(await codeOf(run(w, () => updateEvent(host, path, { kind: 'final' }, 2, w.deps)))).toBe(
    'EVENT_LOCKED',
  );
  expect(await codeOf(run(w, () => cancelEvent(host, path, 'other', 2, w.deps)))).toBe(
    'EVENT_LOCKED',
  );
  expect(w.store.at<EventDoc>(path)?.status).toBe('locked');
});

it('[R-EXM-014] a host is refused even when the lock time has passed but the job has not run yet', async () => {
  const w = makeWorld();
  const { path } = await run(w, () => createEvent(host, post(), w.deps));
  w.clock = START - 7 * DAY;
  expect(await codeOf(run(w, () => updateEvent(host, path, { kind: 'final' }, 1, w.deps)))).toBe(
    'EVENT_LOCKED',
  );
});

it('[R-ACC-015] only the unit admin changes a locked event: host, worker, other roles are refused', async () => {
  const w = makeWorld();
  const path = await locked(w);
  for (const who of [host, worker, otherHost])
    expect(await codeOf(change(w, path, shift, 2, who))).toBe('NOT_AUTHORIZED');
  expect(w.store.at<EventDoc>(path)?.status).toBe('locked');
  const { event } = await change(w, path, shift);
  expect(event.status).toBe('changing');
});

it('[R-ACC-015] an admin of another unit or without multi-factor sign-in is refused', async () => {
  const w = makeWorld();
  const path = await locked(w);
  const noMfa = { ...admin, units: {}, mfaRequired: true };
  expect(await codeOf(change(w, path, shift, 2, noMfa))).toBe('MFA_REQUIRED');
  expect(await codeOf(change(w, path, shift, 2, { ...admin, units: { u2: ['unit_admin'] } }))).toBe(
    'NOT_AUTHORIZED',
  );
});

it('[R-EXM-016] [R-STF-013] the change sets status changing, bumps the version, updates slot copies and credit', async () => {
  const w = makeWorld();
  const path = await locked(w);
  const { event } = await change(w, path, shift);
  expect(event).toMatchObject({
    status: 'changing',
    version: 3,
    changingSince: isoOf(w.clock),
    creditMinutes: 150,
  });
  expect(w.slots.named('copyEventToSlots')[0]?.args[1]).toMatchObject({
    startsAt: shift.startsAt,
    creditMinutes: 150,
    version: 3,
  });
  expect(w.store.paths('orgs/orgA/domainEvents/').map((p) => w.store.at(p)?.['type'])).toContain(
    'event.changed',
  );
});

it('[R-EXM-016] a cancellation by the admin sets changing with cancelling, and emits event.cancelling', async () => {
  const w = makeWorld();
  const path = await locked(w);
  const { event } = await run(w, () =>
    adminCancelEvent(admin, path, 'course_cancelled', 2, w.deps),
  );
  expect(event).toMatchObject({
    status: 'changing',
    cancelling: true,
    cancelReason: 'course_cancelled',
  });
  expect(w.store.paths('orgs/orgA/domainEvents/').map((p) => w.store.at(p)?.['type'])).toContain(
    'event.cancelling',
  );
});

it('[R-EXM-016] a second change while one is in progress is EVENT_CHANGING', async () => {
  const w = makeWorld();
  const path = await locked(w);
  await change(w, path, shift);
  expect(await codeOf(change(w, path, shift, 3))).toBe('EVENT_CHANGING');
});

it('[R-EXM-020] a stale version on an admin change is VERSION_CONFLICT', async () => {
  const w = makeWorld();
  const path = await locked(w);
  expect(await codeOf(change(w, path, shift, 1))).toBe('VERSION_CONFLICT');
});

it('refuses an admin change before the lock, after cancellation, into the past, or of staffing', async () => {
  const w = makeWorld();
  const { path: open } = await run(w, () => createEvent(host, post(), w.deps));
  expect(await codeOf(change(w, open, shift, 1))).toBe('EVENT_NOT_LOCKED');
  const path = await locked(w);
  const past = { startsAt: isoOf(w.clock - DAY), endsAt: isoOf(w.clock - DAY + 60 * MIN) };
  expect(await codeOf(change(w, path, past))).toBe('INVALID_INPUT');
  expect(await codeOf(change(w, path, { extraSlots: 1 }))).toBe('INVALID_INPUT');
  expect(await codeOf(change(w, path, { locationIds: ['a', 'b'] }))).toBe('INVALID_INPUT');
  expect(await codeOf(change(w, path, { locationIds: ['roomZ'] }))).toBe('OK');
  w.store.seed(path, { ...w.store.at(path), status: 'cancelled' });
  expect(await codeOf(change(w, path, shift, 3))).toBe('INVALID_INPUT');
  expect(await codeOf(run(w, () => adminCancelEvent(admin, path, 'nope', 3, w.deps)))).toBe(
    'INVALID_INPUT',
  );
});
