import { expect, it } from 'vitest';
import {} from '../rules';
import { addWork } from './work';
import { PERSON, PID, START, WEEK, codeOf, ledgerAt, makeWorld, slotOf } from './testing.fakes';

const add = (w: ReturnType<typeof makeWorld>, n = 1, minutes = 120, at = START) =>
  w.run((tx, deps) => addWork(tx, PERSON, slotOf(n), 'u1', at, minutes, deps));

it('writes the entry to the ledger of the week the slot starts in and keeps the sum', async () => {
  const w = makeWorld();
  expect(await add(w, 1, 120)).toEqual({ weekKey: WEEK, changed: true });
  await add(w, 2, 90);
  expect(w.store.at(ledgerAt())).toEqual({
    allocatedByUnit: { u1: 600, u2: 300 }, // snapshot of the defaults on the first write
    workMinutes: 210,
    entries: [
      { slotPath: slotOf(1), unitId: 'u1', minutes: 120 },
      { slotPath: slotOf(2), unitId: 'u1', minutes: 90 },
    ],
    version: 2,
  });
});

it('[R-HRS-042] is idempotent by slot path: a repeat changes and writes nothing', async () => {
  const w = makeWorld();
  await add(w);
  const before = w.store.at(ledgerAt());
  expect(await add(w)).toEqual({ weekKey: WEEK, changed: false });
  expect(w.store.at(ledgerAt())).toEqual(before);
});

it('[R-HRS-042] refuses the same slot with other minutes instead of hiding it', async () => {
  const w = makeWorld();
  await add(w);
  const before = w.store.at(ledgerAt());
  expect(await codeOf(add(w, 1, 60))).toBe('LEDGER_CONFLICT');
  expect(w.store.at(ledgerAt())).toEqual(before);
});

it('refuses the same slot named under another unit', async () => {
  const w = makeWorld();
  await add(w);
  const other = w.run((tx, deps) => addWork(tx, PERSON, slotOf(1, 'u1'), 'u2', START, 120, deps));
  expect(await codeOf(other)).toBe('INVALID_INPUT');
});

it('refuses a slot outside the person organization or the named unit', async () => {
  const w = makeWorld();
  const foreign = `orgs/orgB/units/u1/events/e1/slots/s1`;
  expect(
    await codeOf(w.run((tx, deps) => addWork(tx, PERSON, foreign, 'u1', START, 60, deps))),
  ).toBe('INVALID_INPUT');
  expect(
    await codeOf(w.run((tx, deps) => addWork(tx, PERSON, slotOf(1, 'u2'), 'u1', START, 60, deps))),
  ).toBe('INVALID_INPUT');
});

it('[R-HRS-045] fails closed on bad minutes, instants and paths and writes nothing', async () => {
  const w = makeWorld();
  for (const minutes of [0, -5, 1.5, Number.NaN, Infinity, 10_081, '60' as unknown as number]) {
    expect(await codeOf(add(w, 1, minutes))).toBe('INVALID_INPUT');
  }
  const edge = 8.64e15;
  for (const at of [
    Number.NaN,
    Infinity,
    1.5,
    undefined,
    edge + 2,
    -edge - 2,
    2 ** 53 - 1,
  ] as number[]) {
    const call = w.run((tx, deps) => addWork(tx, PERSON, slotOf(1), 'u1', at, 60, deps));
    expect(await codeOf(call)).toBe('INVALID_INPUT');
  }
  const bad = ['', 'orgs/orgA/people', `${PERSON}/ledgers/x`, 'orgs/orgA/people/__proto__'];
  for (const person of bad) {
    expect(
      await codeOf(w.run((tx, deps) => addWork(tx, person, slotOf(1), 'u1', START, 60, deps))),
    ).toBe('INVALID_INPUT');
  }
  expect(
    await codeOf(w.run((tx, deps) => addWork(tx, PERSON, 'nope', 'u1', START, 60, deps))),
  ).toBe('INVALID_INPUT');
  expect(w.store.paths(`orgs/orgA/people/${PID}/ledgers`)).toEqual([]);
});

it('refuses to add past 50 entries in one week', async () => {
  const w = makeWorld();
  const entries = Array.from({ length: 50 }, (_, i) => ({
    slotPath: slotOf(i + 1),
    unitId: 'u1',
    minutes: 1,
  }));
  w.store.seed(ledgerAt(), { allocatedByUnit: {}, workMinutes: 50, entries, version: 1 });
  expect(await codeOf(add(w, 99, 5))).toBe('INVALID_INPUT');
});
