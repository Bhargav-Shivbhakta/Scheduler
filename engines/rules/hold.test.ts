import { describe, expect, it } from 'vitest';
import { checkHold } from './hold';
import type { HoldInput } from './hold';
import { MS_PER_HOUR, MS_PER_MINUTE } from './types';

const NOW = Date.UTC(2027, 2, 8, 12, 0);
const input = (over: Partial<HoldInput> = {}): HoldInput => ({
  slotPath: 'slot/s1',
  eventStartsAt: NOW + 48 * MS_PER_HOUR,
  pendingSurveyCount: 1,
  surveysEnabled: true,
  eligibility: { ok: true, needsOverCapRequest: false },
  holdsDayKey: '2027-03-08',
  timeZone: 'America/Los_Angeles',
  activeHold: null,
  holdsToday: 0,
  now: NOW,
  ...over,
});
const refusal = (i: HoldInput) => {
  const r = checkHold(i);
  return r.ok ? 'OK' : `${r.code}:${r.reason}`;
};

describe('checkHold', () => {
  it('[R-SRV-014] a hold lasts exactly 2 minutes', () => {
    expect(checkHold(input())).toEqual({
      ok: true,
      holdUntil: NOW + 2 * MS_PER_MINUTE,
      existing: false,
    });
  });
  it('[R-SRV-012] needs a pending survey (and the survey flag on)', () => {
    expect(refusal(input({ pendingSurveyCount: 0 }))).toBe('HOLD_NOT_ALLOWED:NO_PENDING_SURVEY');
    expect(refusal(input({ surveysEnabled: false }))).toBe('HOLD_NOT_ALLOWED:NO_PENDING_SURVEY');
    expect(refusal(input({ surveysEnabled: undefined }))).toBe(
      'HOLD_NOT_ALLOWED:NO_PENDING_SURVEY',
    );
  });
  it('[R-SRV-012] only within 72 hours of the start, and never after it', () => {
    expect(refusal(input({ eventStartsAt: NOW + 72 * MS_PER_HOUR }))).toBe('OK');
    expect(refusal(input({ eventStartsAt: NOW + 72 * MS_PER_HOUR + 1 }))).toBe(
      'HOLD_NOT_ALLOWED:OUTSIDE_WINDOW',
    );
    expect(refusal(input({ eventStartsAt: NOW }))).toBe('HOLD_NOT_ALLOWED:OUTSIDE_WINDOW');
    expect(refusal(input({ eventStartsAt: NOW + 1 }))).toBe('OK');
  });
  it('[R-SRV-013] one active hold at a time; an expired hold does not count', () => {
    const live = { slotPath: 'slot/other', until: NOW + 1 };
    expect(refusal(input({ activeHold: live }))).toBe('HOLD_NOT_ALLOWED:ALREADY_HOLDING');
    expect(refusal(input({ activeHold: { ...live, until: NOW } }))).toBe('OK');
  });
  it('[R-SRV-013] at most 3 holds a day', () => {
    expect(refusal(input({ holdsToday: 2 }))).toBe('OK');
    expect(refusal(input({ holdsToday: 3 }))).toBe('HOLD_NOT_ALLOWED:DAILY_LIMIT');
  });
});

describe('checkHold (2)', () => {
  it('[R-CLM-029] refuses when the claim itself is not eligible, whatever the survey state', () => {
    const eligibility = { ok: false as const, reason: 'TIME_CONFLICT' as const };
    expect(refusal(input({ eligibility }))).toBe('HOLD_NOT_ALLOWED:NOT_ELIGIBLE');
  });
  it('[R-CLM-026] a stale or missing day key counts as zero holds today', () => {
    expect(refusal(input({ holdsToday: 3, holdsDayKey: '2027-03-07' }))).toBe('OK');
    expect(refusal(input({ holdsToday: 3, holdsDayKey: null }))).toBe('OK');
    expect(refusal(input({ holdsToday: 3, holdsDayKey: '2027-03-08' }))).toBe(
      'HOLD_NOT_ALLOWED:DAILY_LIMIT',
    );
  });
  it('[R-CLM-026] the day key is the local day, not the UTC day', () => {
    const now = Date.UTC(2027, 2, 9, 3, 0); // Mon 19:00 PST, already Tuesday in UTC
    const base = { now, holdsToday: 3, eventStartsAt: now + MS_PER_HOUR };
    expect(refusal(input({ ...base, holdsDayKey: '2027-03-08' }))).toBe(
      'HOLD_NOT_ALLOWED:DAILY_LIMIT',
    );
    expect(refusal(input({ ...base, holdsDayKey: '2027-03-07' }))).toBe('OK');
  });
  it('[R-SRV-017] holding the same slot again returns the existing hold unchanged', () => {
    const activeHold = { slotPath: 'slot/s1', until: NOW + 30_000 };
    expect(checkHold(input({ activeHold, holdsToday: 3 }))).toEqual({
      ok: true,
      holdUntil: NOW + 30_000,
      existing: true,
    });
  });
  it('[R-SRV-017] an expired hold on the same slot is a new hold', () => {
    const activeHold = { slotPath: 'slot/s1', until: NOW };
    expect(checkHold(input({ activeHold }))).toMatchObject({ ok: true, existing: false });
  });
});
