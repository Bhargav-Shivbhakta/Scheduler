import { expect, it } from 'vitest';
import { cancelEvent, updateEvent } from './update';
import { createEvent } from './create';
import {
  DAY,
  HOUR,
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

async function posted(w: World, over: Record<string, unknown> = {}) {
  return run(w, () => createEvent(host, post(over), w.deps));
}
const edit = (w: World, path: string, patch: unknown, version: unknown, who = host) =>
  run(w, () => updateEvent(who, path, patch, version, w.deps));
const cancel = (
  w: World,
  path: string,
  version: unknown,
  who = host,
  reason: unknown = 'posted_in_error',
) => run(w, () => cancelEvent(who, path, reason, version, w.deps));

it('[R-EXM-001] a host moves an event; lock time, credit and short-notice flag are recomputed', async () => {
  const w = makeWorld();
  const { path } = await posted(w);
  const later = START + 7 * DAY;
  const { event } = await edit(
    w,
    path,
    { startsAt: isoOf(later), endsAt: isoOf(later + 90 * 60_000) },
    1,
  );
  expect(event).toMatchObject({ version: 2, status: 'scheduled', shortNotice: false });
  expect(event.lockAt).toBe(isoOf(later - 7 * DAY));
  expect(event.creditMinutes).toBe(120);
});

it('[R-STF-013] credit minutes follow a change of length', async () => {
  const w = makeWorld();
  const { path, event } = await posted(w);
  expect(event.creditMinutes).toBe(120);
  const next = await edit(w, path, { endsAt: isoOf(START + 180 * 60_000) }, 1);
  expect(next.event.creditMinutes).toBe(210);
  expect(w.slots.named('createSlots').at(-1)?.args[2]).toMatchObject({
    creditMinutes: 210,
  });
});

it('[R-EXM-001] the slot count grows and shrinks with extra slots and rooms', async () => {
  const w = makeWorld();
  const { path } = await posted(w);
  const up = await edit(w, path, { extraSlots: 2, kind: 'final', inPerson: false }, 1);
  expect(up.event).toMatchObject({ requiredSlots: 4, kind: 'final', inPerson: false });
  expect(w.slots.named('createSlots').at(-1)?.args[1]).toBe(4);
  expect(w.store.paths(`${path}/slots/`)).toHaveLength(4);
  const down = await edit(w, path, { extraSlots: 0 }, 2);
  expect(down.event.requiredSlots).toBe(2);
  expect(w.slots.named('createSlots').at(-1)?.args[1]).toBe(2);
  expect(w.store.paths(`${path}/slots/`)).toHaveLength(2);
  const rooms = await edit(w, path, { locationIds: ['a', 'b', 'c'] }, 3);
  expect(rooms.event.requiredSlots).toBe(3);
});

it('[R-EXM-001] [R-EXM-027] a move into the lock window locks it in the same transaction as short notice', async () => {
  const w = makeWorld();
  const { path } = await posted(w);
  w.clock = START - 8 * DAY;
  const sooner = START - 2 * DAY;
  const { event } = await edit(
    w,
    path,
    { startsAt: isoOf(sooner), endsAt: isoOf(sooner + HOUR) },
    1,
  );
  expect(event).toMatchObject({ status: 'locked', shortNotice: true });
  expect(w.slots.named('openSlots')).toHaveLength(0);
  expect(w.slots.named('createSlots').at(-1)?.args[3]).toBe('open');
  expect(w.store.at(`${path}/slots/s1`)).toMatchObject({ state: 'open' });
});

it('[R-EXM-001] a host cancels before the lock; slots are removed and the reason is recorded', async () => {
  const w = makeWorld();
  const { path } = await posted(w);
  const { event } = await cancel(w, path, 1);
  expect(event).toMatchObject({
    status: 'cancelled',
    cancelReason: 'posted_in_error',
    version: 2,
  });
  expect(w.slots.named('createSlots').at(-1)?.args[1]).toBe(0);
  expect(w.store.paths(`${path}/slots/`)).toHaveLength(0);
  expect(await codeOf(edit(w, path, { kind: 'final' }, 2))).toBe('INVALID_INPUT');
});

it('[R-EXM-020] a stale version is VERSION_CONFLICT and changes nothing', async () => {
  const w = makeWorld();
  const { path } = await posted(w);
  await edit(w, path, { kind: 'final' }, 1);
  expect(await codeOf(edit(w, path, { kind: 'midterm' }, 1))).toBe('VERSION_CONFLICT');
  expect(await codeOf(cancel(w, path, 1))).toBe('VERSION_CONFLICT');
  expect(w.store.at<EventDoc>(path)).toMatchObject({ kind: 'final', version: 2 });
});

it('[R-EXM-020] a missing, zero or fractional version is invalid input', async () => {
  const w = makeWorld();
  const { path } = await posted(w);
  for (const v of [undefined, 0, 1.5, '1'])
    expect(await codeOf(edit(w, path, { kind: 'final' }, v))).toBe('INVALID_INPUT');
});

it('only the event hosts may edit; admin, worker, other host and a bad patch are refused', async () => {
  const w = makeWorld();
  const { path } = await posted(w);
  for (const who of [admin, worker, otherHost])
    expect(await codeOf(edit(w, path, { kind: 'final' }, 1, who))).toBe('NOT_AUTHORIZED');
  for (const bad of [{}, { hostIds: [] }, { startsAt: 'x' }, { endsAt: isoOf(START - HOUR) }, null])
    expect(await codeOf(edit(w, path, bad, 1))).toBe('INVALID_INPUT');
  expect(await codeOf(cancel(w, path, 1, host, 'because I said so'))).toBe('INVALID_INPUT');
  expect(await codeOf(cancel(w, path, 1, otherHost))).toBe('NOT_AUTHORIZED');
});

it('refuses an edit of a missing or damaged event', async () => {
  const w = makeWorld();
  const path = 'orgs/orgA/units/u1/events/ghost';
  expect(await codeOf(edit(w, path, { kind: 'final' }, 1))).toBe('INVALID_INPUT');
  w.store.seed(path, { status: 'locked' });
  expect(await codeOf(edit(w, path, { kind: 'final' }, 1))).toBe('INVALID_INPUT');
});
