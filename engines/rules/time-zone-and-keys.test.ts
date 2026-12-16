import { expect, it } from 'vitest';
import { checkEligibility } from './eligibility';
import { isRulesError } from './errors';
import { checkHold } from './hold';
import type { HoldInput } from './hold';
import { decideOverCap } from './overcap';
import type { OverCapInput } from './overcap';
import { baseInput, slotWith, START } from './testing.fixtures';
import { weekKeyFor } from './weeks';
import { localDateKey } from './zone';

const HOUR = 3_600_000;
const NOW = START - 48 * HOUR;
const invalid = (fn: () => unknown): boolean => {
  try {
    fn();
  } catch (e) {
    return isRulesError(e) && e.code === 'INVALID_INPUT';
  }
  return false;
};
const hold = (over: Record<string, unknown> = {}) =>
  ({
    slotPath: 's/1',
    eventStartsAt: START,
    pendingSurveyCount: 1,
    surveysEnabled: true,
    eligibility: { ok: true, needsOverCapRequest: false },
    activeHold: null,
    holdsToday: 3,
    holdsDayKey: '2027-03-08',
    timeZone: 'America/Los_Angeles',
    now: NOW,
    ...over,
  }) as unknown as HoldInput;

const ZONES = [undefined, null, '', '   ', 5, 'Nowhere/City'];

it('[R-CLM-027] a missing, empty or invalid time zone throws INVALID_INPUT in every entry point', () => {
  for (const tz of ZONES) {
    const name = String(tz);
    expect(
      invalid(() => checkEligibility(baseInput({ timeZone: tz as string }))),
      name,
    ).toBe(true);
    expect(
      invalid(() => weekKeyFor(START, tz as string)),
      name,
    ).toBe(true);
    expect(
      invalid(() => localDateKey(START, tz as string)),
      name,
    ).toBe(true);
    expect(
      invalid(() => checkHold(hold({ timeZone: tz }))),
      name,
    ).toBe(true);
  }
  expect(weekKeyFor(START, 'UTC')).toBe('2027-W10');
});

it('[R-CLM-026] the hold day key must be a real date no later than today in the org zone', () => {
  for (const key of [
    '2027-3-8',
    '20270308',
    '2027-02-30',
    '2027-13-01',
    'today',
    '2027-03-08T00',
    5,
    undefined,
  ]) {
    expect(
      invalid(() => checkHold(hold({ holdsDayKey: key }))),
      String(key),
    ).toBe(true);
  }
  expect(invalid(() => checkHold(hold({ holdsDayKey: '2027-03-09' })))).toBe(true);
  expect(invalid(() => checkHold(hold({ holdsDayKey: '2099-01-01' })))).toBe(true);
});

it('[R-CLM-026] today counts, an earlier day counts as 0, and null counts as 0', () => {
  const reason = (key: string | null) => {
    const r = checkHold(hold({ holdsDayKey: key }));
    return r.ok ? 'OK' : r.reason;
  };
  expect(reason('2027-03-08')).toBe('DAILY_LIMIT');
  expect(reason('2027-03-07')).toBe('OK');
  expect(reason('2020-02-29')).toBe('OK');
  expect(reason(null)).toBe('OK');
});

const cap = (over: Record<string, unknown> = {}) =>
  ({
    allocatedMinutes: 600,
    workMinutes: 270,
    slotMinutes: 90,
    softWeeklyMinutes: 1200,
    hardWorkWeeklyMinutes: 1200,
    requestExpiresAt: START - 24 * HOUR,
    now: NOW,
    ...over,
  }) as unknown as OverCapInput;

it('[R-HRS-037] decideOverCap applies the hour ceiling (default 1200, caller-supplied otherwise)', () => {
  const high = { softWeeklyMinutes: 2400, hardWorkWeeklyMinutes: 2400 };
  expect(invalid(() => decideOverCap(cap(high)))).toBe(true);
  expect(invalid(() => decideOverCap(cap({ softWeeklyMinutes: 1201 })))).toBe(true);
  expect(decideOverCap(cap({ ...high, hourCeilingMinutes: 2400 }))).toMatchObject({ ok: true });
  expect(invalid(() => decideOverCap(cap({ hourCeilingMinutes: 600 })))).toBe(true);
  expect(invalid(() => decideOverCap(cap({ hourCeilingMinutes: Number.NaN })))).toBe(true);
});

it('[R-HRS-037] a null hourCeilingMinutes throws in decideOverCap and checkEligibility', () => {
  expect(invalid(() => decideOverCap(cap({ hourCeilingMinutes: null })))).toBe(true);
  expect(invalid(() => checkEligibility(baseInput({ hourCeilingMinutes: null as never })))).toBe(
    true,
  );
});

it('[R-HRS-038] decideOverCap rejects a hard limit above the soft limit', () => {
  expect(
    invalid(() => decideOverCap(cap({ softWeeklyMinutes: 900, hardWorkWeeklyMinutes: 1000 }))),
  ).toBe(true);
  expect(decideOverCap(cap({ softWeeklyMinutes: 900, hardWorkWeeklyMinutes: 900 }))).toMatchObject({
    ok: true,
  });
});

it('[R-HRS-040] an over-cap request cannot be approved at or after its expiry', () => {
  const at = START - 24 * HOUR;
  expect(decideOverCap(cap({ now: at }))).toEqual({ ok: false, reason: 'REQUEST_EXPIRED' });
  expect(decideOverCap(cap({ now: at + 1 }))).toEqual({ ok: false, reason: 'REQUEST_EXPIRED' });
  expect(decideOverCap(cap({ now: at - 1 }))).toMatchObject({ ok: true });
});

it('[R-CLM-028] slot times must equal the event times, or the input throws', () => {
  const start = START + 60_000;
  expect(invalid(() => checkEligibility(baseInput({ slot: slotWith({ startsAt: start }) })))).toBe(
    true,
  );
  const end = baseInput().slot.endsAt;
  expect(
    invalid(() => checkEligibility(baseInput({ slot: slotWith({ endsAt: end + 60_000 }) }))),
  ).toBe(true);
});
