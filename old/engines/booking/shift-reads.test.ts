import { expect, it } from 'vitest';
import { claimSlot } from './claim';
import { readOwnShifts, readSlotShift } from './shift-reads';
import { codeOf, ctxOf, makeWorld, slotPath, UNIT_PATH } from './testing.fakes';

const wide = { fromMs: 0, toMs: Number.MAX_SAFE_INTEGER };

it('[R-RPT-011] reads only the caller\u2019s own booked slots in the unit, and cannot name another person', async () => {
  const w = makeWorld(['w1', 'w2'], 2);
  await claimSlot(ctxOf('w1'), slotPath(1), w.runtime);
  await claimSlot(ctxOf('w2'), slotPath(2), w.runtime);
  const mine = await w.runtime.transact((s) => readOwnShifts(ctxOf('w1'), s.tx, UNIT_PATH, wide));
  expect(mine.map((m) => m.slotPath)).toEqual([slotPath(1)]);
  expect(mine[0]).toMatchObject({ minutes: expect.any(Number), eventId: expect.any(String) });
  const theirs = await w.runtime.transact((s) => readOwnShifts(ctxOf('w2'), s.tx, UNIT_PATH, wide));
  expect(theirs.map((m) => m.slotPath)).toEqual([slotPath(2)]);
});

it('[R-RPT-011] leaves out other units and times outside the range, and refuses a bad range or path', async () => {
  const w = makeWorld(['w1'], 1);
  await claimSlot(ctxOf('w1'), slotPath(1), w.runtime);
  const other = 'orgs/o1/units/u9';
  expect(await w.runtime.transact((s) => readOwnShifts(ctxOf('w1'), s.tx, other, wide))).toEqual(
    [],
  );
  expect(
    await w.runtime.transact((s) =>
      readOwnShifts(ctxOf('w1'), s.tx, UNIT_PATH, { fromMs: 0, toMs: 1 }),
    ),
  ).toEqual([]);
  const bad = [
    w.runtime.transact((s) =>
      readOwnShifts(ctxOf('w1'), s.tx, UNIT_PATH, { fromMs: 0, toMs: 1.5 }),
    ),
    w.runtime.transact((s) => readOwnShifts(ctxOf('w1'), s.tx, 'nope', wide)),
    w.runtime.transact((s) => readOwnShifts({}, s.tx, UNIT_PATH, wide)),
  ];
  for (const p of bad) expect(await codeOf(p)).toBe('INVALID_INPUT');
});

it('[R-RPT-011] a slot view holds times, credit and state, and no person', async () => {
  const w = makeWorld(['w1'], 1);
  await claimSlot(ctxOf('w1'), slotPath(1), w.runtime);
  const v = await w.runtime.transact((s) => readSlotShift(s.tx, slotPath(1)));
  expect(v).toMatchObject({ slotPath: slotPath(1), state: 'assigned' });
  expect(v.endsAt).toBeGreaterThan(v.startsAt);
  expect(JSON.stringify(v)).not.toMatch(/w1/);
  expect(await codeOf(w.runtime.transact((s) => readSlotShift(s.tx, `${slotPath(1)}x/y`)))).toBe(
    'INVALID_INPUT',
  );
});
