import { expect, it } from 'vitest';
import {} from '../rules';
import { addWork } from './work';
import { PERSON, PID, START, WEEK, codeOf, ledgerAt, makeWorld, slotOf } from './testing.fakes';

const add = (w: ReturnType<typeof makeWorld>, n = 1, minutes = 120, at = START) =>
  w.run((tx) => addWork(tx, PERSON, slotOf(n), 'u1', at, minutes));

it('writes the entry to the ledger of the week the slot starts in and keeps the sum', async () => {
  const w = makeWorld();
  expect(await add(w, 1, 120)).toEqual({ weekKey: WEEK, changed: true });
  await add(w, 2, 90);
  expect(w.store.at(ledgerAt())).toEqual({
    allocatedByUnit: {},
    workMinutes: 210,
    entries: [
      { slotPath: slotOf(1), unitId: 'u1', minutes: 120 },
      { slotPath: slotOf(2), unitId: 'u1', minutes: 90 },
    ],
    version: 2,
  });
});

it('is idempotent by slot path: a repeat changes and writes nothing', async () => {
  const w = makeWorld();
  await add(w);
  const before = w.store.at(ledgerAt());
  expect(await add(w)).toEqual({ weekKey: WEEK, changed: false });
  expect(w.store.at(ledgerAt())).toEqual(before);
});

it('refuses the same slot with other minutes or another unit instead of hiding it', async () => {
  const w = makeWorld();
  await add(w);
  expect(await codeOf(add(w, 1, 60))).toBe('LEDGER_CONFLICT');
  const other = w.run((tx) => addWork(tx, PERSON, slotOf(1, 'u1'), 'u2', START, 120));
  expect(await codeOf(other)).toBe('INVALID_INPUT');
});

it('refuses a slot outside the person organization or the named unit', async () => {
  const w = makeWorld();
  const foreign = `orgs/orgB/units/u1/events/e1/slots/s1`;
  expect(await codeOf(w.run((tx) => addWork(tx, PERSON, foreign, 'u1', START, 60)))).toBe(
    'INVALID_INPUT',
  );
  expect(await codeOf(w.run((tx) => addWork(tx, PERSON, slotOf(1, 'u2'), 'u1', START, 60)))).toBe(
    'INVALID_INPUT',
  );
});

it('fails closed on bad minutes, instants and paths and writes nothing', async () => {
  const w = makeWorld();
  for (const minutes of [0, -5, 1.5, Number.NaN, Infinity, 10_081, '60' as unknown as number]) {
    expect(await codeOf(add(w, 1, minutes))).toBe('INVALID_INPUT');
  }
  for (const at of [Number.NaN, Infinity, 1.5, undefined as unknown as number]) {
    const call = w.run((tx) => addWork(tx, PERSON, slotOf(1), 'u1', at, 60));
    expect(await codeOf(call)).toBe('INVALID_INPUT');
  }
  const bad = ['', 'orgs/orgA/people', `${PERSON}/ledgers/x`, 'orgs/orgA/people/__proto__'];
  for (const person of bad) {
    expect(await codeOf(w.run((tx) => addWork(tx, person, slotOf(1), 'u1', START, 60)))).toBe(
      'INVALID_INPUT',
    );
  }
  expect(await codeOf(w.run((tx) => addWork(tx, PERSON, 'nope', 'u1', START, 60)))).toBe(
    'INVALID_INPUT',
  );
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
