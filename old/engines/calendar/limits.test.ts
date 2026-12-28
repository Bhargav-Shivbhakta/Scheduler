import { expect, it } from 'vitest';
import { adminCancelEvent, adminUpdateEvent } from './admin';
import { addBusyBlock, MAX_BUSY_BLOCKS } from './busy';
import { createEvent } from './create';
import { lockDue } from './lock';
import { cancelEvent } from './update';
import {
  DAY,
  ORG,
  START,
  admin,
  codeOf,
  host,
  isoOf,
  makeWorld,
  post,
  run,
  worker,
} from './testing.fakes';
import type { World } from './testing.fakes';

const posted = (w: World) => run(w, () => createEvent(host, post(), w.deps)).then((r) => r.path);
const create = (w: World, over: Record<string, unknown>) =>
  codeOf(run(w, () => createEvent(host, post(over), w.deps)));

it('[R-EXM-028] cancellation reasons are fixed codes; free text is rejected', async () => {
  const w = makeWorld();
  const path = await posted(w);
  for (const r of ['because I said so', '', 5, undefined])
    expect(await codeOf(run(w, () => cancelEvent(host, path, r, 1, w.deps)))).toBe('INVALID_INPUT');
  expect(await codeOf(run(w, () => cancelEvent(host, path, 'other', 1, w.deps)))).toBe('OK');
});

it('[R-EXM-029] rooms, extra slots and length are capped', async () => {
  const w = makeWorld();
  const rooms = (n: number) => Array.from({ length: n }, (_, i) => `r${i}`);
  expect(await create(w, { locationIds: rooms(11) })).toBe('INVALID_INPUT');
  expect(await create(w, { locationIds: rooms(10) })).toBe('OK');
  expect(await create(w, { extraSlots: 21 })).toBe('INVALID_INPUT');
  expect(await create(w, { extraSlots: 20 })).toBe('OK');
  expect(await create(w, { endsAt: isoOf(START + 1441 * 60_000) })).toBe('INVALID_INPUT');
  expect(await create(w, { endsAt: isoOf(START + 1440 * 60_000) })).toBe('OK');
});

it('[R-EXM-029] a worker has at most 200 busy blocks', async () => {
  const w = makeWorld();
  const personPath = `orgs/${ORG}/people/pw1`;
  const pattern = { kind: 'weekly', isoWeekday: 1, startMinute: 0, endMinute: 60 };
  for (let i = 0; i < MAX_BUSY_BLOCKS; i++)
    w.store.seed(`${personPath}/busyBlocks/b${i}`, { source: 'roster', pattern });
  const add = run(w, () => addBusyBlock(worker, { personPath, pattern }, w.deps));
  expect(await codeOf(add)).toBe('INVALID_INPUT');
});

it('[R-EXM-030] an admin change cannot change the slot count of a locked event', async () => {
  const w = makeWorld();
  const path = await posted(w);
  w.clock = START - 7 * DAY;
  await run(w, () => lockDue(path, w.deps));
  const go = (patch: unknown) =>
    codeOf(run(w, () => adminUpdateEvent(admin, path, patch, 2, w.deps)));
  expect(await go({ extraSlots: 3 })).toBe('INVALID_INPUT');
  expect(await go({ locationIds: ['a', 'b'] })).toBe('INVALID_INPUT');
  expect(w.slots.named('copyEventToSlots')).toHaveLength(0);
  expect(await go({ startsAt: isoOf(START + DAY), endsAt: isoOf(START + DAY + 3_600_000) })).toBe(
    'OK',
  );
});

it('[R-EXM-031] admin changes on an unlocked event are EVENT_NOT_LOCKED', async () => {
  const w = makeWorld();
  const path = await posted(w);
  const patch = { startsAt: isoOf(START + DAY), endsAt: isoOf(START + DAY + 3_600_000) };
  expect(await codeOf(run(w, () => adminUpdateEvent(admin, path, patch, 1, w.deps)))).toBe(
    'EVENT_NOT_LOCKED',
  );
  expect(await codeOf(run(w, () => adminCancelEvent(admin, path, 'other', 1, w.deps)))).toBe(
    'EVENT_NOT_LOCKED',
  );
});
