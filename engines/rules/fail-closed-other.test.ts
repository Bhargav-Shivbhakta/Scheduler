import fc from 'fast-check';
import { expect, it } from 'vitest';
import { checkDrop } from './drop';
import type { DropInput } from './drop';
import { isRulesError } from './errors';
import { checkHold } from './hold';
import type { HoldInput } from './hold';
import { decideOverCap } from './overcap';
import type { OverCapInput } from './overcap';

const START = Date.UTC(2027, 2, 10, 18, 0);
const HOUR = 3_600_000;
const drop = (over: Record<string, unknown> = {}) =>
  ({
    workerId: 'w1',
    assigneeId: 'w1',
    event: { startsAt: START, endsAt: START + HOUR, status: 'locked' },
    unitPolicy: { lateDropHours: 24 },
    now: START - 48 * HOUR,
    ...over,
  }) as unknown as DropInput;
const hold = (over: Record<string, unknown> = {}) =>
  ({
    slotPath: 's/1',
    eventStartsAt: START,
    pendingSurveyCount: 1,
    surveysEnabled: true,
    eligibility: { ok: true, needsOverCapRequest: false },
    activeHold: null,
    holdsToday: 0,
    holdsDayKey: '2027-03-08',
    timeZone: 'America/Los_Angeles',
    now: START - 48 * HOUR,
    ...over,
  }) as unknown as HoldInput;
const cap = (over: Record<string, unknown> = {}) =>
  ({
    allocatedMinutes: 600,
    workMinutes: 270,
    slotMinutes: 90,
    softWeeklyMinutes: 1200,
    hardWorkWeeklyMinutes: 1200,
    requestExpiresAt: START - 24 * HOUR,
    now: START - 48 * HOUR,
    ...over,
  }) as unknown as OverCapInput;

function throwsInvalid(fn: () => unknown): boolean {
  try {
    fn();
  } catch (e) {
    return isRulesError(e) && e.code === 'INVALID_INPUT';
  }
  return false;
}

it('[R-DRP-001, R-DRP-002] checkDrop rejects bad instants, policy and ids', () => {
  const bads = [
    drop({ now: Number.NaN }),
    drop({ now: undefined }),
    drop({ event: { startsAt: Number.NaN, endsAt: START, status: 'locked' } }),
    drop({ event: { startsAt: START, endsAt: START - 1, status: 'locked' } }),
    drop({ event: { startsAt: START, endsAt: START + HOUR, status: 'bogus' } }),
    drop({ event: undefined }),
    drop({ unitPolicy: {} }),
    drop({ unitPolicy: { lateDropHours: -1 } }),
    drop({ workerId: '' }),
    drop({ assigneeId: undefined }),
    null as never,
  ];
  for (const b of bads) expect(throwsInvalid(() => checkDrop(b))).toBe(true);
});

it('[R-DRP-001] a drop needs a locked event: any other status is refused', () => {
  for (const status of ['scheduled', 'cancelled', 'completed'] as const) {
    const event = { startsAt: START, endsAt: START + HOUR, status };
    expect(checkDrop(drop({ event }))).toMatchObject({ ok: false, reason: 'EVENT_NOT_LOCKED' });
  }
  expect(checkDrop(drop())).toEqual({ ok: true, late: false });
});

it('[R-SRV-012, R-SRV-013] checkHold rejects bad instants, counts and day keys', () => {
  const bads = [
    hold({ now: Number.NaN }),
    hold({ eventStartsAt: Number.NaN }),
    hold({ pendingSurveyCount: undefined }),
    hold({ pendingSurveyCount: -1 }),
    hold({ holdsToday: Number.NaN }),
    hold({ holdsDayKey: undefined }),
    hold({ timeZone: 'Nowhere/City' }),
    hold({ eligibility: undefined }),
    hold({ activeHold: { slotPath: 's/2', until: Number.NaN } }),
    hold({ activeHold: 5 }),
    hold({ surveysEnabled: 'yes' }),
    hold({ slotPath: '' }),
  ];
  for (const b of bads) expect(throwsInvalid(() => checkHold(b))).toBe(true);
});

it('[R-HRS-027, R-HRS-030] decideOverCap rejects bad numbers and refuses an expired request', () => {
  const bads = [
    'allocatedMinutes',
    'workMinutes',
    'slotMinutes',
    'softWeeklyMinutes',
    'hardWorkWeeklyMinutes',
    'requestExpiresAt',
    'now',
  ];
  for (const key of bads) {
    for (const v of [Number.NaN, undefined, Number.POSITIVE_INFINITY, '5']) {
      expect(
        throwsInvalid(() => decideOverCap(cap({ [key]: v }))),
        `${key}=${String(v)}`,
      ).toBe(true);
    }
  }
  for (const key of bads.slice(0, 5)) {
    expect(
      throwsInvalid(() => decideOverCap(cap({ [key]: -500 }))),
      key,
    ).toBe(true);
    expect(
      throwsInvalid(() => decideOverCap(cap({ [key]: 1.5 }))),
      key,
    ).toBe(true);
  }
  expect(decideOverCap(cap({ now: START - 24 * HOUR }))).toEqual({
    ok: false,
    reason: 'REQUEST_EXPIRED',
  });
  expect(decideOverCap(cap({ now: START - 24 * HOUR - 1 }))).toMatchObject({ ok: true });
});

const wild = fc.oneof(
  fc.integer({ min: -2000, max: 3000 }),
  fc.double({ noNaN: false }),
  fc.constantFrom(Number.NaN, Number.POSITIVE_INFINITY, -0, undefined, null, '90'),
);

it('[R-HRS-027] property: with adversarial values it throws INVALID_INPUT or returns a safe answer', () => {
  fc.assert(
    fc.property(wild, wild, wild, wild, (a, w, s, soft) => {
      const input = cap({
        allocatedMinutes: a,
        workMinutes: w,
        slotMinutes: s,
        softWeeklyMinutes: soft,
      });
      let r;
      try {
        r = decideOverCap(input);
      } catch (e) {
        expect(isRulesError(e) && e.code).toBe('INVALID_INPUT');
        return;
      }
      if (!r.ok) return;
      const [an, wn, sn, sf] = [a, w, s, soft] as number[];
      expect(Number.isSafeInteger(r.newAllocatedMinutes) && r.newAllocatedMinutes >= 0).toBe(true);
      expect(r.newAllocatedMinutes).toBeLessThanOrEqual(an as number);
      expect(r.newAllocatedMinutes + (wn as number) + (sn as number)).toBeLessThanOrEqual(
        sf as number,
      );
    }),
  );
});
