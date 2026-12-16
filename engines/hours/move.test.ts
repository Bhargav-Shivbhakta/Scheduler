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
  w.run((tx) => addWork(tx, PERSON, slotOf(n), 'u1', at, minutes));

it('removes the entry and keeps the sum; a repeat or an absent slot changes nothing', async () => {
  const w = makeWorld();
  await add(w, 1, 120);
  await add(w, 2, 90);
  expect(await w.run((tx) => removeWork(tx, PERSON, slotOf(1), START))).toEqual({
    weekKey: WEEK,
    changed: true,
  });
  expect(w.store.at(ledgerAt())).toMatchObject({ workMinutes: 90, version: 3 });
  const before = w.store.at(ledgerAt());
  expect((await w.run((tx) => removeWork(tx, PERSON, slotOf(1), START))).changed).toBe(false);
  expect(w.store.at(ledgerAt())).toEqual(before);
});

it('writes nothing for a week that has no ledger document', async () => {
  const w = makeWorld();
  expect((await w.run((tx) => removeWork(tx, PERSON, slotOf(1), START))).changed).toBe(false);
  expect(w.store.paths('orgs/orgA/people/pw1/ledgers')).toEqual([]);
});

it('fails closed on a bad slot path, instant or person', async () => {
  const w = makeWorld();
  expect(await codeOf(w.run((tx) => removeWork(tx, PERSON, 'x', START)))).toBe('INVALID_INPUT');
  expect(await codeOf(w.run((tx) => removeWork(tx, PERSON, slotOf(1), Number.NaN)))).toBe(
    'INVALID_INPUT',
  );
  expect(await codeOf(w.run((tx) => removeWork(tx, 'orgs/orgA', slotOf(1), START)))).toBe(
    'INVALID_INPUT',
  );
});

it('moves the entry to the right week and writes both weeks in one transaction', async () => {
  const w = makeWorld();
  await add(w, 1, 120);
  const next = START + 7 * DAY;
  const res = await w.run((tx) => moveWork(tx, PERSON, slotOf(1), START, next, 150));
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
  const res = await w.run((tx) => moveWork(tx, PERSON, slotOf(1), START, START + DAY, 180));
  expect(res).toMatchObject({ fromWeekKey: WEEK, toWeekKey: WEEK, changed: true });
  expect(w.store.at(ledgerAt())).toMatchObject({ workMinutes: 180, version: 2 });
  const again = await w.run((tx) => moveWork(tx, PERSON, slotOf(1), START, START + DAY, 180));
  expect(again.changed).toBe(false);
});

it('is a no-op on a retry after the entry already moved', async () => {
  const w = makeWorld();
  await add(w, 1, 120);
  const next = START + 7 * DAY;
  await w.run((tx) => moveWork(tx, PERSON, slotOf(1), START, next, 150));
  const retry = await w.run((tx) => moveWork(tx, PERSON, slotOf(1), START, next, 150));
  expect(retry.changed).toBe(false);
  expect(w.store.at(ledgerAt(PID, '2027-W11'))).toMatchObject({ workMinutes: 150, version: 1 });
});

it('never loses hours: an entry found nowhere, or with other minutes, is refused', async () => {
  const w = makeWorld();
  const next = START + 7 * DAY;
  expect(await codeOf(w.run((tx) => moveWork(tx, PERSON, slotOf(1), START, next, 60)))).toBe(
    'WORK_NOT_FOUND',
  );
  expect(await codeOf(w.run((tx) => moveWork(tx, PERSON, slotOf(1), START, START, 60)))).toBe(
    'WORK_NOT_FOUND',
  );
  await add(w, 1, 120);
  await w.run((tx) => moveWork(tx, PERSON, slotOf(1), START, next, 150));
  expect(await codeOf(w.run((tx) => moveWork(tx, PERSON, slotOf(1), START, next, 99)))).toBe(
    'WORK_NOT_FOUND',
  );
});

it('refuses to move onto a week that already holds the slot', async () => {
  const w = makeWorld();
  await add(w, 1, 120);
  await add(w, 1, 120, START + 7 * DAY);
  const next = START + 7 * DAY;
  expect(await codeOf(w.run((tx) => moveWork(tx, PERSON, slotOf(1), START, next, 120)))).toBe(
    'LEDGER_CONFLICT',
  );
  expect(w.store.at(ledgerAt())).toMatchObject({ workMinutes: 120 });
});

it('fails closed on bad input', async () => {
  const w = makeWorld();
  await add(w, 1, 120);
  const bad = (a: number, b: number, m: number) =>
    codeOf(w.run((tx) => moveWork(tx, PERSON, slotOf(1), a, b, m)));
  expect(await bad(Number.NaN, START, 60)).toBe('INVALID_INPUT');
  expect(await bad(START, Infinity, 60)).toBe('INVALID_INPUT');
  expect(await bad(START, START, 0)).toBe('INVALID_INPUT');
  expect(await codeOf(w.run((tx) => moveWork(tx, PERSON, 'bad', START, START, 60)))).toBe(
    'INVALID_INPUT',
  );
});

it('refuses a second write and a read of a ledger the transaction already wrote', async () => {
  const w = makeWorld();
  const twice = w.run(async (tx) => {
    await addWork(tx, PERSON, slotOf(1), 'u1', START, 60);
    await addWork(tx, PERSON, slotOf(2), 'u1', START, 60);
  });
  expect(await codeOf(twice)).toBe('SAME_TRANSACTION');
  expect(w.store.paths('orgs/orgA/people/pw1/ledgers')).toEqual([]);
  const readAfter = w.run(async (tx) => {
    await addWork(tx, PERSON, slotOf(1), 'u1', START, 60);
    await removeWork(tx, PERSON, slotOf(1), START);
  });
  expect(await codeOf(readAfter)).toBe('SAME_TRANSACTION');
});

it('allows two different weeks in one transaction and leaves nothing behind on failure', async () => {
  const w = makeWorld();
  await w.run(async (tx) => {
    await addWork(tx, PERSON, slotOf(1), 'u1', START, 60);
    await addWork(tx, PERSON, slotOf(2), 'u1', START + 7 * DAY, 60);
  });
  expect(w.store.paths('orgs/orgA/people/pw1/ledgers')).toHaveLength(2);
  const failed = w.run(async (tx) => {
    await addWork(tx, PERSON, slotOf(3), 'u1', START, 60);
    throw new Error('later step failed');
  });
  await expect(failed).rejects.toThrow('later step failed');
  expect(w.store.at(ledgerAt())).toMatchObject({ workMinutes: 60 });
});

it('changes only the named entry when the week holds several', async () => {
  const w = makeWorld();
  await add(w, 1, 120);
  await add(w, 2, 90);
  await w.run((tx) => moveWork(tx, PERSON, slotOf(2), START, START, 45));
  expect(w.store.at(ledgerAt())).toMatchObject({
    workMinutes: 165,
    entries: [
      { slotPath: slotOf(1), minutes: 120 },
      { slotPath: slotOf(2), minutes: 45 },
    ],
  });
});
