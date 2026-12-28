import { describe, expect, it } from 'vitest';
import { checkEligibility } from './eligibility';
import { API_CODE_FOR_REASON } from './reasons';
import { baseInput, START } from './testing.fixtures';
import { MS_PER_MINUTE } from './types';

const END = START + 50 * MS_PER_MINUTE;
const CREDIT_END = START + 90 * MS_PER_MINUTE; // creditMinutes is 90 in the fixture

const withWindow = (startsAt: number, endsAt: number) =>
  baseInput({ access: { startsAt, endsAt } });

describe('access window in eligibility (1/2)', () => {
  it('[R-CLM-040] allows a shift whose credited end is exactly the access end', () => {
    const r = checkEligibility(withWindow(START - 1000, CREDIT_END));
    expect(r.ok).toBe(true);
  });

  it('[R-CLM-040] refuses a shift whose credited end is 1 minute after the access end', () => {
    const r = checkEligibility(withWindow(START - 1000, CREDIT_END - MS_PER_MINUTE));
    expect(r).toEqual({ ok: false, reason: 'ACCESS_ENDS' });
  });

  it('[R-CLM-040] uses the slot end when it is later than the credit', () => {
    const input = baseInput({
      access: { startsAt: START - 1000, endsAt: END },
      slot: { ...baseInput().slot, creditMinutes: 10 },
    });
    expect(checkEligibility(input).ok).toBe(true);
    const tooShort = baseInput({
      access: { startsAt: START - 1000, endsAt: END - 1 },
      slot: { ...baseInput().slot, creditMinutes: 10 },
    });
    expect(checkEligibility(tooShort)).toEqual({ ok: false, reason: 'ACCESS_ENDS' });
  });

  it('[R-CLM-040] refuses a shift that starts before access starts', () => {
    const r = checkEligibility(withWindow(START + 1, START + 10 * 86_400_000));
    expect(r).toEqual({ ok: false, reason: 'ACCESS_NOT_STARTED' });
  });

  it('[R-CLM-040] allows a shift that starts exactly when access starts', () => {
    expect(checkEligibility(withWindow(START, START + 86_400_000)).ok).toBe(true);
  });

  it('[R-CLM-040] checks the window in approval mode too (over-20 approval, admin move)', () => {
    const input = { ...withWindow(START - 1000, CREDIT_END - 1), mode: 'approval' as const };
    expect(checkEligibility(input)).toEqual({ ok: false, reason: 'ACCESS_ENDS' });
  });
});

describe('access window in eligibility (2/2)', () => {
  it('[R-CLM-040] maps both reasons to NOT_ELIGIBLE with the reason named', () => {
    expect(API_CODE_FOR_REASON.ACCESS_ENDS).toEqual({
      code: 'NOT_ELIGIBLE',
      reason: 'ACCESS_ENDS',
    });
    expect(API_CODE_FOR_REASON.ACCESS_NOT_STARTED).toEqual({
      code: 'NOT_ELIGIBLE',
      reason: 'ACCESS_NOT_STARTED',
    });
  });

  it.each([
    ['missing', undefined],
    ['null', null],
    ['not an object', 5],
    ['start missing', { endsAt: START }],
    ['end before start', { startsAt: START, endsAt: START - 1 }],
    ['NaN start', { startsAt: Number.NaN, endsAt: START }],
  ])('[R-CLM-040] fails closed when the window is %s', (_name, access) => {
    expect(() => checkEligibility(baseInput({ access: access as never }))).toThrow();
  });
});
