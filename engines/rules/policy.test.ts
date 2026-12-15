import { describe, expect, it } from 'vitest';
import {
  DEFAULT_ORG_POLICY,
  DEFAULT_UNIT_POLICY,
  updateOrgPolicy,
  updateUnitPolicy,
  validateOrgPolicy,
  validateUnitPolicy,
} from './policy';
import { isRulesError } from './errors';
import { requiredSlots } from './staffing';

function code(fn: () => unknown): string {
  try {
    fn();
  } catch (e) {
    return isRulesError(e) ? e.code : 'UNTYPED';
  }
  return 'OK';
}

describe('policy defaults and validation', () => {
  it('carries the default caps and accepts a changed cap', () => {
    expect(DEFAULT_UNIT_POLICY.weeklyClaimCap).toBe(3);
    expect(DEFAULT_UNIT_POLICY.dailyShiftCap).toBe(1);
    const next = updateUnitPolicy(DEFAULT_UNIT_POLICY, { weeklyClaimCap: 4, dailyShiftCap: 2 });
    expect(next).toMatchObject({ weeklyClaimCap: 4, dailyShiftCap: 2, lockDays: 7 });
  });
});

describe('policy defaults and validation (2)', () => {
  it('accepts a different top-tier boundary and rejects bad tier lists', () => {
    const tiers = [
      { maxHeadcount: 30, slots: 1 },
      { maxHeadcount: 70, slots: 2 },
      { maxHeadcount: 125, slots: 3 },
      { maxHeadcount: null, slots: 4 },
    ];
    const next = updateUnitPolicy(DEFAULT_UNIT_POLICY, { tiers });
    expect(requiredSlots(120, 1, 0, next)).toBe(3);
    expect(requiredSlots(126, 1, 0, next)).toBe(4);
    const bad = [
      [],
      'x',
      [{ maxHeadcount: 30, slots: 1 }],
      [
        { maxHeadcount: null, slots: 1 },
        { maxHeadcount: null, slots: 2 },
      ],
      [
        { maxHeadcount: 30, slots: 2 },
        { maxHeadcount: 20, slots: 3 },
        { maxHeadcount: null, slots: 3 },
      ],
      [
        { maxHeadcount: 30, slots: 2 },
        { maxHeadcount: null, slots: 1 },
      ],
      [
        { maxHeadcount: 30, slots: 1, extra: 1 },
        { maxHeadcount: null, slots: 1 },
      ],
    ];
    for (const b of bad)
      expect(code(() => updateUnitPolicy(DEFAULT_UNIT_POLICY, { tiers: b }))).toBe('INVALID_INPUT');
  });
});

describe('policy defaults and validation (3)', () => {
  it('rejects unknown keys, non-objects and out-of-range values', () => {
    const cases: unknown[] = [
      null,
      [],
      5,
      { nope: 1 },
      { weeklyClaimCap: 0 },
      { dailyShiftCap: 1.5 },
      { lockDays: -1 },
      { bufferMinutes: '15' },
      { roundToMinutes: 0 },
      { lateDropHours: -2 },
      { alertHours: 'x' },
      { alertHours: [24, 48] },
      { alertHours: [48, 48] },
      { alertHours: [0] },
    ];
    for (const c of cases)
      expect(code(() => updateUnitPolicy(DEFAULT_UNIT_POLICY, c))).toBe('INVALID_INPUT');
    expect(code(() => validateUnitPolicy({}))).toBe('INVALID_INPUT');
    expect(validateUnitPolicy(DEFAULT_UNIT_POLICY)).toEqual(DEFAULT_UNIT_POLICY);
    expect(DEFAULT_UNIT_POLICY.alertHours).toEqual([72, 48, 24]);
    expect(DEFAULT_UNIT_POLICY.bufferMinutes).toBe(15);
    expect(DEFAULT_UNIT_POLICY.roundToMinutes).toBe(30);
    expect(DEFAULT_UNIT_POLICY.lateDropHours).toBe(24);
  });
});

describe('policy defaults and validation (4)', () => {
  it('validates organization policy', () => {
    expect(DEFAULT_ORG_POLICY).toEqual({
      softWeeklyMinutes: 1200,
      hardWorkWeeklyMinutes: 1200,
      workweekStartDay: 1,
    });
    expect(
      updateOrgPolicy(DEFAULT_ORG_POLICY, { softWeeklyMinutes: 900, hardWorkWeeklyMinutes: 900 })
        .softWeeklyMinutes,
    ).toBe(900);
    expect(validateOrgPolicy(DEFAULT_ORG_POLICY)).toEqual(DEFAULT_ORG_POLICY);
    for (const c of [{ softWeeklyMinutes: 0 }, { x: 1 }, { hardWorkWeeklyMinutes: 1.5 }]) {
      expect(code(() => updateOrgPolicy(DEFAULT_ORG_POLICY, c))).toBe('INVALID_INPUT');
    }
  });
});
