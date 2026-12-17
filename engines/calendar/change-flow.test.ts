import { expect, it } from 'vitest';
import { matchesCatalog } from '../audit';
import { adminCancelEvent, adminUpdateEvent, completeChange, findStuckChanges } from './admin';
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
  post,
  run,
  type World,
} from './testing.fakes';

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

async function shortNotice(w: World) {
  w.clock = START - 3 * DAY;
  return (await run(w, () => createEvent(host, post(), w.deps))).path;
}

it('[R-EXM-012] within 15 minutes the host corrects through the change path (status changing)', async () => {
  const w = makeWorld();
  const path = await shortNotice(w);
  w.clock += 14 * MIN;
  const { event } = await run(w, () => updateEvent(host, path, shift, 1, w.deps));
  expect(event).toMatchObject({ status: 'changing', version: 2, updatedBy: 'ph1' });
  expect(w.slots.named('copyEventToSlots')).toHaveLength(1);
});

it('[R-EXM-012] within 15 minutes the host may cancel, through the change path', async () => {
  const w = makeWorld();
  const path = await shortNotice(w);
  const { event } = await run(w, () => cancelEvent(host, path, 'posted_in_error', 1, w.deps));
  expect(event).toMatchObject({ status: 'changing', cancelling: true });
});

it('[R-EXM-012] [R-EXM-014] after 15 minutes the host is refused with EVENT_LOCKED', async () => {
  const w = makeWorld();
  const path = await shortNotice(w);
  w.clock += 15 * MIN;
  expect(await codeOf(run(w, () => updateEvent(host, path, shift, 1, w.deps)))).toBe(
    'EVENT_LOCKED',
  );
});

it('[R-EXM-012] the correction cannot change staffing, and an event that is not short notice gets no window', async () => {
  const w = makeWorld();
  const path = await shortNotice(w);
  expect(await codeOf(run(w, () => updateEvent(host, path, { extraSlots: 1 }, 1, w.deps)))).toBe(
    'INVALID_INPUT',
  );
  const other = makeWorld();
  const normal = await locked(other);
  expect(await codeOf(run(other, () => updateEvent(host, normal, shift, 2, other.deps)))).toBe(
    'EVENT_LOCKED',
  );
});

it('[R-EXM-016] Booking completes a change: changing becomes locked, once, at the produced version', async () => {
  const w = makeWorld();
  const path = await locked(w);
  await change(w, path, shift);
  const done = await run(w, () => completeChange(path, 3, w.deps));
  expect(done.event).toMatchObject({ status: 'locked', changingSince: null, version: 4 });
  expect(await codeOf(run(w, () => completeChange(path, 3, w.deps)))).toBe('VERSION_CONFLICT');
  expect(await codeOf(run(w, () => completeChange(path, 4, w.deps)))).toBe('INVALID_INPUT');
});

const reopened = (w: World) =>
  w.store
    .paths('orgs/orgA/domainEvents/')
    .map((p) => w.store.at<{ type: string; payload: Record<string, unknown> }>(p))
    .filter((e) => e?.type === 'slot.reopened')
    .map((e) => e?.payload);

const slotIds = (w: World, path: string) =>
  w.store
    .paths(`${path}/slots/`)
    .map((p) => p.split('/').pop() as string)
    .sort();
const setState = (w: World, path: string, id: string, state: string) =>
  w.store.seed(`${path}/slots/${id}`, { ...w.store.at(`${path}/slots/${id}`), state });

it('[R-EXM-016] [R-NOT-036] a completed change re-announces only the slots it created or freed, once, and none for a cancellation', async () => {
  const w = makeWorld();
  const path = await locked(w);
  const [first, second] = slotIds(w, path) as [string, string];
  setState(w, path, first, 'assigned');
  await change(w, path, shift);
  setState(w, path, first, 'open'); // freed by the change
  await run(w, () => completeChange(path, 3, w.deps));
  const slots = reopened(w);
  expect(slots).toHaveLength(1);
  expect(slots[0]).toMatchObject({ path: `${path}/slots/${first}`, unitId: 'u1', version: 4 });
  expect(matchesCatalog('slot.reopened', slots[0])).toBe(true);
  expect(String(slots[0]?.['path'])).not.toContain(second);
  expect(w.store.at(path)).not.toHaveProperty('openBefore');
  expect(await codeOf(run(w, () => completeChange(path, 3, w.deps)))).toBe('VERSION_CONFLICT');
  expect(reopened(w)).toHaveLength(1);
  await run(w, () => adminCancelEvent(admin, path, 'other', 4, w.deps));
  await run(w, () => completeChange(path, 5, w.deps));
  expect(reopened(w)).toHaveLength(1);
});

it('[R-EXM-016] [R-NOT-036] a change that frees nothing announces nothing, and a missing "open before" list announces every open slot', async () => {
  const w = makeWorld();
  const path = await locked(w);
  await change(w, path, shift);
  expect(w.store.at<{ openBefore: string[] }>(path)?.openBefore).toEqual(slotIds(w, path));
  await run(w, () => completeChange(path, 3, w.deps));
  expect(reopened(w)).toHaveLength(0);
  const other = makeWorld();
  const again = await locked(other);
  await change(other, again, shift);
  const stored = other.store.at<Record<string, unknown>>(again) ?? {};
  const legacy = Object.fromEntries(Object.entries(stored).filter(([k]) => k !== 'openBefore'));
  other.store.seed(again, legacy);
  await run(other, () => completeChange(again, 3, other.deps));
  expect(reopened(other)).toHaveLength(slotIds(other, again).length);
});

it('a cancellation completes as cancelled', async () => {
  const w = makeWorld();
  const path = await locked(w);
  await run(w, () => adminCancelEvent(admin, path, 'other', 2, w.deps));
  const done = await run(w, () => completeChange(path, 3, w.deps));
  expect(done.event.status).toBe('cancelled');
});

const at = (min: number) => isoOf(START - min * MIN);
const rows = [
  { path: 'a', status: 'changing', changingSince: at(11) },
  { path: 'b', status: 'changing', changingSince: at(10) },
  { path: 'c', status: 'changing', changingSince: at(2) },
  { path: 'd', status: 'locked', changingSince: null },
];
it('[R-EXM-017] returns events that have been changing for more than 10 minutes, and only those', () => {
  expect(findStuckChanges(rows, new Date(START)).map((r) => r.path)).toEqual(['a']);
  expect(findStuckChanges(rows, new Date(START + 1)).map((r) => r.path)).toEqual(['a', 'b']);
});

it('[R-EXM-017] refuses a changing event with no start time and an invalid clock', () => {
  const bad = [{ path: 'x', status: 'changing', changingSince: null }];
  expect(() => findStuckChanges(bad, new Date(START))).toThrow('no start time');
  expect(() => findStuckChanges(rows, new Date(Number.NaN))).toThrow('not valid');
});

it('[R-EXM-038] a sweeper may ask for a shorter wait, and a wait that is not a whole number is refused', () => {
  expect(findStuckChanges(rows, new Date(START), 1).map((r) => r.path)).toEqual(['a', 'b', 'c']);
  for (const bad of [0, 1.5, Number.NaN])
    expect(() => findStuckChanges(rows, new Date(START), bad)).toThrow('wait');
});

it('[R-API-007] a change keeps the old and new time and rooms in a server-only record, and no person', async () => {
  const w = makeWorld();
  const path = await locked(w);
  const before = w.store.at<Record<string, unknown>>(path);
  await change(w, path, shift);
  const kept = w.store.at<Record<string, unknown>>(`${path}/private/lastChange`);
  expect(kept).toMatchObject({
    version: 3,
    before: { startsAt: before?.['startsAt'], endsAt: before?.['endsAt'] },
    after: { startsAt: shift.startsAt, endsAt: shift.endsAt },
  });
  expect(JSON.stringify(kept)).not.toMatch(/personId|actorId|updatedBy/);
});
