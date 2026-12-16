import { expect, it } from 'vitest';
import { DEFAULT_UNIT_POLICY } from '../rules';
import { creditFor, passedThresholds, planEvent } from './derive';
import { HOUR, START } from './testing.fakes';

it('[R-EXM-011] a threshold counts as passed when its moment is now or earlier', () => {
  expect(passedThresholds(START, START - 48 * HOUR, [72, 48, 24])).toEqual([72, 48]);
  expect(passedThresholds(START, START - 48 * HOUR - 1, [72, 48, 24])).toEqual([72]);
  expect(passedThresholds(START, START - 200 * HOUR, [72, 48, 24])).toEqual([]);
});

it('[R-STF-013] credit minutes are recomputed from time and length with the unit buffer and rounding', () => {
  expect(creditFor(START, START + 60 * 60_000, DEFAULT_UNIT_POLICY)).toBe(90);
  expect(creditFor(START, START + 75 * 60_000, DEFAULT_UNIT_POLICY)).toBe(120);
  expect(creditFor(START, START + 90 * 60_000, DEFAULT_UNIT_POLICY)).toBe(120);
});

it('plans slots, lock time and short notice together', () => {
  const plan = planEvent(
    { headcount: 100, roomCount: 1, extra: 0, startsAt: START, endsAt: START + 3_600_000 },
    DEFAULT_UNIT_POLICY,
    START - 3 * 86_400_000,
  );
  expect(plan).toMatchObject({ requiredSlots: 3, shortNotice: true, creditMinutes: 90 });
  expect(() =>
    planEvent(
      { headcount: 0, roomCount: 1, extra: 0, startsAt: START, endsAt: START + 1 },
      DEFAULT_UNIT_POLICY,
      0,
    ),
  ).toThrow();
});
