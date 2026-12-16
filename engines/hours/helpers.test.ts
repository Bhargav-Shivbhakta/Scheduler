import { expect, it } from 'vitest';
import { setAllocation } from './allocation';
import { HoursError, isHoursError, viaRules } from './errors';
import { parsePersonPath, parseSlotPath, parseUnitPath, requireWeekKey } from './paths';
import { writeLedger } from './store';
import { EMPTY_LEDGER } from './types';
import { validateOrgPolicy } from '../rules';
import {
  PERSON,
  UNIT_PATH,
  WEEK,
  admin,
  codeOf,
  ledgerAt,
  ledgerDoc,
  makeWorld,
} from './testing.fakes';

it('recognizes its own errors', () => {
  expect(isHoursError(new HoursError('INVALID_INPUT', 'x'))).toBe(true);
  expect(isHoursError(new Error('x'))).toBe(false);
});

it('turns a Rules error into INVALID_INPUT and lets any other error through', () => {
  expect(() => viaRules(() => validateOrgPolicy(null))).toThrow(HoursError);
  const other = new TypeError('boom');
  expect(() =>
    viaRules(() => {
      throw other;
    }),
  ).toThrow(other);
  expect(() =>
    viaRules(() => {
      throw 'text';
    }),
  ).toThrow('text');
});

it('stores version + 1 and refuses a second write of the same path in one transaction', async () => {
  const w = makeWorld();
  const doc = { ...EMPTY_LEDGER, allocatedByUnit: { u1: 5 } };
  const twice = w.run(async (tx) => {
    writeLedger(tx, 'orgA', 'pw1', WEEK, doc);
    writeLedger(tx, 'orgA', 'pw1', WEEK, doc);
  });
  expect(await codeOf(twice)).toBe('SAME_TRANSACTION');
  await w.run((tx) => Promise.resolve(writeLedger(tx, 'orgA', 'pw1', WEEK, doc)));
  expect(w.store.at(ledgerAt())).toEqual({
    ...ledgerDoc({ allocatedByUnit: { u1: 5 } }),
    version: 1,
  });
});

it('refuses to write a document whose work minutes are not the sum of its entries', async () => {
  const w = makeWorld();
  const broken = { ...EMPTY_LEDGER, workMinutes: 10 };
  const call = w.run((tx) => Promise.resolve(writeLedger(tx, 'orgA', 'pw1', WEEK, broken)));
  expect(await codeOf(call)).toBe('LEDGER_INVALID');
  expect(w.store.paths('orgs/orgA/people/pw1/ledgers')).toEqual([]);
});

it('refuses an allocation for a 51st unit in one week', async () => {
  const w = makeWorld();
  const many = Object.fromEntries(Array.from({ length: 50 }, (_, i) => [`x${i}`, 1]));
  w.store.seed(ledgerAt(), ledgerDoc({ allocatedByUnit: many }));
  const call = w.run((_t, deps) =>
    setAllocation(admin, PERSON, UNIT_PATH, WEEK, 5, 'correction', deps),
  );
  expect(await codeOf(call)).toBe('INVALID_INPUT');
});

it('refuses paths that are not text', () => {
  expect(() => parsePersonPath(42)).toThrow(HoursError);
  expect(() => parseUnitPath(undefined)).toThrow(HoursError);
  expect(() => parseSlotPath({})).toThrow(HoursError);
});

it('[R-HRS-045] refuses a week key that does not exist, and accepts the 53rd week of a year that has one', async () => {
  const w = makeWorld();
  for (const key of ['2027-W53', '2021-W53', '2026-W54', '2027-W00', '2027-w05', '27-W05']) {
    expect(() => requireWeekKey(key)).toThrow(HoursError);
    const call = w.run((_t, deps) =>
      setAllocation(admin, PERSON, UNIT_PATH, key, 5, 'correction', deps),
    );
    expect(await codeOf(call)).toBe('INVALID_INPUT');
  }
  for (const key of ['2026-W53', '2020-W53', '2015-W53', '2004-W53', '2027-W52'])
    expect(requireWeekKey(key)).toBe(key);
  expect(() => requireWeekKey(7)).toThrow(HoursError);
});
