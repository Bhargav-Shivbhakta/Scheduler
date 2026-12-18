import { expect, it } from 'vitest';
import { backfillCheckInCloses } from './migrate-close';
import { EVENT_PATH, NOW, iso, makeWorld, slotPath } from './testing.fakes';

const clock = () => new Date(NOW);

it('[R-CHK-040] fills a missing close at 10 minutes after the start, never past the end, and runs twice safely', async () => {
  const w = makeWorld(['w1', 'w2'], 2);
  const old = w.store.at(slotPath(1)) as Record<string, unknown>;
  const without = { ...old };
  delete without['checkInClosesAt'];
  w.store.seed(slotPath(1), {
    ...without,
    endsAt: iso(Date.parse(String(old['startsAt'])) + 300_000),
  });
  const run = () => w.runtime.transact((s) => backfillCheckInCloses(s.tx, EVENT_PATH, clock));
  expect(await run()).toBe(1);
  const slot = w.store.at(slotPath(1)) as Record<string, unknown>;
  expect(slot['checkInClosesAt']).toBe(slot['endsAt']);
  expect(await run()).toBe(0);
});

it('[R-CHK-040] a slot with unreadable times is refused, not guessed', async () => {
  const w = makeWorld(['w1'], 1);
  const old = w.store.at(slotPath(1)) as Record<string, unknown>;
  const without = { ...old };
  delete without['checkInClosesAt'];
  w.store.seed(slotPath(1), { ...without, startsAt: 'soon' });
  await expect(
    w.runtime.transact((s) => backfillCheckInCloses(s.tx, EVENT_PATH, clock)),
  ).rejects.toMatchObject({ code: 'RECORD_INVALID' });
});
