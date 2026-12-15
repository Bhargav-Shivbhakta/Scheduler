import { expect, it } from 'vitest';
import { isRulesError } from './errors';
import { DEFAULT_ORG_POLICY, updateOrgPolicy, validateOrgPolicy } from './policy';

const code = (fn: () => unknown): string => {
  try {
    fn();
  } catch (e) {
    return isRulesError(e) ? e.code : 'UNTYPED';
  }
  return 'OK';
};
const org = (over: Record<string, unknown>) => ({ ...DEFAULT_ORG_POLICY, ...over });

it('[R-HRS-034, R-HRS-001] soft or hard above the ceiling is rejected; the ceiling is a parameter', () => {
  expect(code(() => validateOrgPolicy(org({ softWeeklyMinutes: 1201 })))).toBe('INVALID_INPUT');
  expect(code(() => validateOrgPolicy(org({ hardWorkWeeklyMinutes: 1201 })))).toBe('INVALID_INPUT');
  const big = org({ softWeeklyMinutes: 1500, hardWorkWeeklyMinutes: 1500 });
  expect(code(() => validateOrgPolicy(big))).toBe('INVALID_INPUT');
  expect(validateOrgPolicy(big, 1500).softWeeklyMinutes).toBe(1500);
  expect(code(() => updateOrgPolicy(DEFAULT_ORG_POLICY, { softWeeklyMinutes: 1501 }, 1500))).toBe(
    'INVALID_INPUT',
  );
  expect(code(() => validateOrgPolicy(DEFAULT_ORG_POLICY, 0))).toBe('INVALID_INPUT');
  expect(code(() => validateOrgPolicy(DEFAULT_ORG_POLICY, Number.NaN))).toBe('INVALID_INPUT');
});

it('[R-HRS-034, R-HRS-001] the hard limit cannot be above the soft limit', () => {
  expect(
    code(() => validateOrgPolicy(org({ softWeeklyMinutes: 900, hardWorkWeeklyMinutes: 901 }))),
  ).toBe('INVALID_INPUT');
  const ok = validateOrgPolicy(org({ softWeeklyMinutes: 1200, hardWorkWeeklyMinutes: 600 }));
  expect(ok.hardWorkWeeklyMinutes).toBe(600);
});

it('[R-CLM-009] workweekStartDay is 1 to 7 and defaults to 1 when absent', () => {
  for (const v of [0, 8, 1.5, Number.NaN, '3']) {
    expect(code(() => validateOrgPolicy(org({ workweekStartDay: v })))).toBe('INVALID_INPUT');
  }
  const absent = { softWeeklyMinutes: 1200, hardWorkWeeklyMinutes: 1200 };
  expect(validateOrgPolicy(absent).workweekStartDay).toBe(1);
  expect(validateOrgPolicy(org({ workweekStartDay: 7 })).workweekStartDay).toBe(7);
});
