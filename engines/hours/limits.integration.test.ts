import { expect, it } from 'vitest';
import { allocationFor, setAllocation } from './allocation';
import { ledgerView } from './view';
import { addWork } from './work';
import {
  DAY,
  PERSON,
  START,
  UNIT_PATH,
  WEEK,
  admin,
  codeOf,
  ledgerAt,
  makeWorld,
  slotOf,
} from './testing.fakes';

it('[R-HRS-048] soft limit and past-week refusals leave the ledger as the view sees it', async () => {
  const w = makeWorld();
  await w.run((tx, deps) => addWork(tx, PERSON, slotOf(1), 'u1', START, 300, deps));
  const set = (m: number, reason = 'planned_grading', week = WEEK) =>
    w.run((_t, deps) => setAllocation(admin, PERSON, UNIT_PATH, week, m, reason, deps));
  expect(await codeOf(set(601))).toBe('HOUR_CAP_SOFT');
  expect(await codeOf(set(500))).toBe('OK');
  expect(await w.run((tx) => ledgerView(tx, PERSON, WEEK))).toEqual({
    allocatedMinutes: 800,
    workMinutes: 300,
  });
  w.clock = START + 8 * DAY;
  expect(await codeOf(set(400))).toBe('WEEK_IN_PAST');
  expect(await codeOf(set(400, 'correction'))).toBe('OK');
  expect(w.store.at(ledgerAt())).toMatchObject({ allocatedByUnit: { u1: 400, u2: 300 } });
});

it('[R-HRS-045] invalid input is refused with a fixed code and nothing is written', async () => {
  const w = makeWorld();
  const bad = [
    w.run((_t, deps) =>
      setAllocation(admin, PERSON, UNIT_PATH, WEEK, 1.5, 'planned_grading', deps),
    ),
    w.run((_t, deps) => setAllocation(admin, PERSON, UNIT_PATH, WEEK, 10, 'because', deps)),
    w.run((_t, deps) =>
      setAllocation(admin, PERSON, UNIT_PATH, 'bad-week', 10, 'correction', deps),
    ),
    w.run((tx) => ledgerView(tx, PERSON, 'bad-week')),
    w.run((tx) => allocationFor(tx, PERSON, UNIT_PATH, '2027-W99')),
  ];
  for (const p of bad) expect(await codeOf(p)).toBe('INVALID_INPUT');
  expect(w.store.paths('orgs/orgA/people/pw1/ledgers')).toEqual([]);
});
