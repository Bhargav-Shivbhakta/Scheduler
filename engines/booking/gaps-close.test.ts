import { expect, it } from 'vitest';
import { claimSlot } from './claim';
import { backfillCheckInCloses } from './migrate-close';
import { findWorkerSlot, setCheckInClose, settleWorkerSlot } from './set-attendance';
import { EVENT_PATH, NOW, ctxOf, makeWorld, slotPath } from './testing.fakes';

const clock = () => new Date(NOW);
const MORE_THAN_100 = 101;

it('[R-CHK-040] an event with more than 100 slots is refused, and a slot with no version gets version 1', async () => {
  const big = makeWorld(['w1'], MORE_THAN_100);
  await expect(
    big.runtime.transact((s) => backfillCheckInCloses(s.tx, EVENT_PATH, clock)),
  ).rejects.toMatchObject({ code: 'RECORD_INVALID' });
  const w = makeWorld(['w1'], 1);
  const old = { ...(w.store.at(slotPath(1)) as Record<string, unknown>) };
  delete old['checkInClosesAt'];
  delete old['version'];
  w.store.seed(slotPath(1), old);
  await w.runtime.transact((s) => backfillCheckInCloses(s.tx, EVENT_PATH, clock));
  expect(w.store.at(slotPath(1))).toMatchObject({ version: 1 });
});

it('[R-CHK-031] extending the close refuses an event with more than 100 slots', async () => {
  const big = makeWorld(['w1'], MORE_THAN_100);
  await expect(
    big.runtime.transact((s) =>
      setCheckInClose(s.tx, EVENT_PATH, new Date(NOW).toISOString(), clock),
    ),
  ).rejects.toMatchObject({ code: 'RECORD_INVALID' });
});

it('[R-EXM-041] settling a slot to the state it is already in changes nothing', async () => {
  const w = makeWorld(['w1', 'w2'], 2);
  await claimSlot(ctxOf('w1'), slotPath(1), w.runtime);
  const found = await w.runtime.transact((s) => findWorkerSlot(s.tx, EVENT_PATH, 'w1'));
  if (found === undefined) throw new Error('expected a slot');
  const out = await w.runtime.transact((s) => settleWorkerSlot(s, found, 'assigned', 'x'));
  expect(out.changed).toBe(false);
});
