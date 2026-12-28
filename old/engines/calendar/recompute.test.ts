import { expect, it } from 'vitest';
import { adminUpdateEvent, completeChange } from './admin';
import { createEvent } from './create';
import { lockDue } from './lock';
import { updateEvent } from './update';
import { DAY, HOUR, START, admin, host, isoOf, makeWorld, post, run } from './testing.fakes';
import type { World } from './testing.fakes';

async function lockedEvent(w: World) {
  const { path } = await run(w, () => createEvent(host, post(), w.deps));
  w.clock = START - 7 * DAY;
  await run(w, () => lockDue(path, w.deps));
  return path;
}
const move = (startMs: number) => ({ startsAt: isoOf(startMs), endsAt: isoOf(startMs + HOUR) });

it('[R-EXM-033] a locked event moved later recomputes its lock fields and stays locked', async () => {
  const w = makeWorld();
  const path = await lockedEvent(w);
  const patch = move(START + 10 * DAY);
  const { event } = await run(w, () => adminUpdateEvent(admin, path, patch, 2, w.deps));
  expect(event).toMatchObject({
    lockAt: isoOf(START + 3 * DAY),
    shortNotice: false,
    alertsSent: [],
  });
  const done = await run(w, () => completeChange(path, 3, w.deps));
  expect(done.event).toMatchObject({ status: 'locked', lockedAt: isoOf(START - 7 * DAY) });
});

it('[R-EXM-033] a locked event moved earlier marks only the thresholds passed for the new start', async () => {
  const w = makeWorld();
  const path = await lockedEvent(w);
  const patch = move(w.clock + 30 * HOUR);
  const { event } = await run(w, () => adminUpdateEvent(admin, path, patch, 2, w.deps));
  expect(event.alertsSent).toEqual([72, 48]);
  expect(event).toMatchObject({ shortNotice: true, lockAt: isoOf(w.clock + 30 * HOUR - 7 * DAY) });
});

it('[R-EXM-033] a host edit before the lock recomputes lockAt, shortNotice and alertsSent', async () => {
  const w = makeWorld();
  const { path } = await run(w, () => createEvent(host, post(), w.deps));
  const patch = move(START + 5 * DAY);
  const { event } = await run(w, () => updateEvent(host, path, patch, 1, w.deps));
  expect(event).toMatchObject({
    lockAt: isoOf(START - 2 * DAY),
    shortNotice: false,
    alertsSent: [],
  });
  expect(event.status).toBe('scheduled');
});
