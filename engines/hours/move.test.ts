import { expect, it } from 'vitest';
import {} from '../rules';
import { addWork, moveWork, removeWork } from './work';
import {
  DAY,
  PERSON,
  PID,
  START,
  WEEK,
  codeOf,
  ledgerAt,
  makeWorld,
  slotOf,
} from './testing.fakes';

const add = (w: ReturnType<typeof makeWorld>, n = 1, minutes = 120, at = START) =>
  w.run((tx, deps) => addWork(tx, PERSON, slotOf(n), 'u1', at, minutes, deps));

it('[R-HRS-042] removes the entry and keeps the sum; a repeat or an absent slot changes nothing', async () => {
  const w = makeWorld();
  await add(w, 1, 120);
  await add(w, 2, 90);
  expect(await w.run((tx, deps) => removeWork(tx, PERSON, slotOf(1), START, deps))).toEqual({
    weekKey: WEEK,
    changed: true,
  });
  expect(w.store.at(ledgerAt())).toMatchObject({ workMinutes: 90, version: 3 });
  const before = w.store.at(ledgerAt());
  expect((await w.run((tx, deps) => removeWork(tx, PERSON, slotOf(1), START, deps))).changed).toBe(
    false,
  );
  expect(w.store.at(ledgerAt())).toEqual(before);
});

it('[R-HRS-042] writes nothing for a week that has no ledger document', async () => {
  const w = makeWorld();
  expect((await w.run((tx, deps) => removeWork(tx, PERSON, slotOf(1), START, deps))).changed).toBe(
    false,
  );
  expect(w.store.paths('orgs/orgA/people/pw1/ledgers')).toEqual([]);
});

it('[R-HRS-045] fails closed on a bad slot path, instant or person', async () => {
  const w = makeWorld();
  expect(await codeOf(w.run((tx, deps) => removeWork(tx, PERSON, 'x', START, deps)))).toBe(
    'INVALID_INPUT',
  );
  expect(
    await codeOf(w.run((tx, deps) => removeWork(tx, PERSON, slotOf(1), Number.NaN, deps))),
  ).toBe('INVALID_INPUT');
  expect(
    await codeOf(w.run((tx, deps) => removeWork(tx, 'orgs/orgA', slotOf(1), START, deps))),
  ).toBe('INVALID_INPUT');
  expect(w.store.paths('orgs/orgA/people/pw1/ledgers')).toEqual([]);
});

it('[R-HRS-042] moves the entry to the right week and writes both weeks in one transaction', async () => {
  const w = makeWorld();
  await add(w, 1, 120);
  const next = START + 7 * DAY;
  const res = await w.run((tx, deps) => moveWork(tx, PERSON, slotOf(1), START, next, 150, deps));
  expect(res).toEqual({ fromWeekKey: WEEK, toWeekKey: '2027-W11', changed: true });
  expect(w.store.at(ledgerAt())).toMatchObject({ workMinutes: 0, entries: [] });
  expect(w.store.at(ledgerAt(PID, '2027-W11'))).toMatchObject({
    workMinutes: 150,
    entries: [{ slotPath: slotOf(1), unitId: 'u1', minutes: 150 }],
  });
});

it('changes the minutes in place when the week stays the same', async () => {
  const w = makeWorld();
  await add(w, 1, 120);
  const res = await w.run((tx, deps) =>
    moveWork(tx, PERSON, slotOf(1), START, START + DAY, 180, deps),
  );
  expect(res).toMatchObject({ fromWeekKey: WEEK, toWeekKey: WEEK, changed: true });
  expect(w.store.at(ledgerAt())).toMatchObject({ workMinutes: 180, version: 2 });
  const again = await w.run((tx, deps) =>
    moveWork(tx, PERSON, slotOf(1), START, START + DAY, 180, deps),
  );
  expect(again.changed).toBe(false);
});

it('is a no-op on a retry after the entry already moved', async () => {
  const w = makeWorld();
  await add(w, 1, 120);
  const next = START + 7 * DAY;
  await w.run((tx, deps) => moveWork(tx, PERSON, slotOf(1), START, next, 150, deps));
  const retry = await w.run((tx, deps) => moveWork(tx, PERSON, slotOf(1), START, next, 150, deps));
  expect(retry.changed).toBe(false);
  expect(w.store.at(ledgerAt(PID, '2027-W11'))).toMatchObject({ workMinutes: 150, version: 1 });
});

it('never loses hours: an entry found nowhere, or with other minutes, is refused', async () => {
  const w = makeWorld();
  const next = START + 7 * DAY;
  expect(
    await codeOf(w.run((tx, deps) => moveWork(tx, PERSON, slotOf(1), START, next, 60, deps))),
  ).toBe('WORK_NOT_FOUND');
  expect(
    await codeOf(w.run((tx, deps) => moveWork(tx, PERSON, slotOf(1), START, START, 60, deps))),
  ).toBe('WORK_NOT_FOUND');
  await add(w, 1, 120);
  await w.run((tx, deps) => moveWork(tx, PERSON, slotOf(1), START, next, 150, deps));
  expect(
    await codeOf(w.run((tx, deps) => moveWork(tx, PERSON, slotOf(1), START, next, 99, deps))),
  ).toBe('WORK_NOT_FOUND');
});

it('refuses to move onto a week that already holds the slot', async () => {
  const w = makeWorld();
  await add(w, 1, 120);
  await add(w, 1, 120, START + 7 * DAY);
  const next = START + 7 * DAY;
  expect(
    await codeOf(w.run((tx, deps) => moveWork(tx, PERSON, slotOf(1), START, next, 120, deps))),
  ).toBe('LEDGER_CONFLICT');
  expect(w.store.at(ledgerAt())).toMatchObject({ workMinutes: 120 });
});

it('[R-HRS-045] fails closed on bad input', async () => {
  const w = makeWorld();
  await add(w, 1, 120);
  const bad = (a: number, b: number, m: number) =>
    codeOf(w.run((tx, deps) => moveWork(tx, PERSON, slotOf(1), a, b, m, deps)));
  expect(await bad(Number.NaN, START, 60)).toBe('INVALID_INPUT');
  expect(await bad(START, Infinity, 60)).toBe('INVALID_INPUT');
  for (const minutes of [0, -1, 1.5, Number.NaN]) {
    expect(await bad(START, START, minutes)).toBe('INVALID_INPUT');
  }
  expect(w.store.at(ledgerAt())).toMatchObject({ workMinutes: 120, version: 1 });
  expect(
    await codeOf(w.run((tx, deps) => moveWork(tx, PERSON, 'bad', START, START, 60, deps))),
  ).toBe('INVALID_INPUT');
});

it('refuses a second write and a read of a ledger the transaction already wrote', async () => {
  const w = makeWorld();
  const twice = w.run(async (tx, deps) => {
    await addWork(tx, PERSON, slotOf(1), 'u1', START, 60, deps);
    await addWork(tx, PERSON, slotOf(2), 'u1', START, 60, deps);
  });
  expect(await codeOf(twice)).toBe('SAME_TRANSACTION');
  expect(w.store.paths('orgs/orgA/people/pw1/ledgers')).toEqual([]);
  const readAfter = w.run(async (tx, deps) => {
    await addWork(tx, PERSON, slotOf(1), 'u1', START, 60, deps);
    await removeWork(tx, PERSON, slotOf(1), START, deps);
  });
  expect(await codeOf(readAfter)).toBe('SAME_TRANSACTION');
});

it('allows two different weeks in one transaction and leaves nothing behind on failure', async () => {
  const w = makeWorld();
  await w.run(async (tx, deps) => {
    await addWork(tx, PERSON, slotOf(1), 'u1', START, 60, deps);
    await addWork(tx, PERSON, slotOf(2), 'u1', START + 7 * DAY, 60, deps);
  });
  expect(w.store.paths('orgs/orgA/people/pw1/ledgers')).toHaveLength(2);
  const failed = w.run(async (tx, deps) => {
    await addWork(tx, PERSON, slotOf(3), 'u1', START, 60, deps);
    throw new Error('later step failed');
  });
  await expect(failed).rejects.toThrow('later step failed');
  expect(w.store.at(ledgerAt())).toMatchObject({ workMinutes: 60 });
});

it('changes only the named entry when the week holds several', async () => {
  const w = makeWorld();
  await add(w, 1, 120);
  await add(w, 2, 90);
  await w.run((tx, deps) => moveWork(tx, PERSON, slotOf(2), START, START, 45, deps));
  expect(w.store.at(ledgerAt())).toMatchObject({
    workMinutes: 165,
    entries: [
      { slotPath: slotOf(1), minutes: 120 },
      { slotPath: slotOf(2), minutes: 45 },
    ],
  });
});
