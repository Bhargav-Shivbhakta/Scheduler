import { expect, it } from 'vitest';
import { checkEligibility } from './eligibility';
import type { EligibilityInput } from './eligibility';
import { isRulesError } from './errors';
import { DEFAULT_UNIT_POLICY } from './policy';
import { baseInput, emptyBooking, slotWith, START } from './testing.fixtures';

const bad = (over: Record<string, unknown>) => ({ ...baseInput(), ...over }) as never;
const withSlot = (p: Record<string, unknown>) => bad({ slot: slotWith(p as never) });
const withBooking = (p: Record<string, unknown>) => bad({ booking: { ...emptyBooking, ...p } });
const withUnit = (p: Record<string, unknown>) =>
  bad({ unitPolicy: { ...DEFAULT_UNIT_POLICY, ...p } });
const withEvent = (p: Record<string, unknown>) => bad({ event: { ...baseInput().event, ...p } });
const weekly = (p: Record<string, unknown>) => ({
  kind: 'weekly',
  isoWeekday: 3,
  startMinute: 540,
  endMinute: 600,
  ...p,
});

const PROBES: ReadonlyArray<readonly [string, unknown]> = [
  ['ledger {}', bad({ ledger: {} })],
  ['ledger missing', bad({ ledger: undefined })],
  ['ledger NaN work', bad({ ledger: { allocatedMinutes: 0, workMinutes: Number.NaN } })],
  ['ledger negative allocation', bad({ ledger: { allocatedMinutes: -1, workMinutes: 0 } })],
  ['credit NaN', withSlot({ creditMinutes: Number.NaN })],
  ['credit -500', withSlot({ creditMinutes: -500 })],
  ['credit fraction', withSlot({ creditMinutes: 1.5 })],
  ['credit missing', withSlot({ creditMinutes: undefined })],
  ['weekly cap undefined', withUnit({ weeklyClaimCap: undefined })],
  ['daily cap undefined', withUnit({ dailyShiftCap: undefined })],
  ['daily cap NaN', withUnit({ dailyShiftCap: Number.NaN })],
  ['unit policy missing', bad({ unitPolicy: undefined })],
  ['org policy missing soft', bad({ orgPolicy: { hardWorkWeeklyMinutes: 1200 } })],
  [
    'org policy hard above soft',
    bad({ orgPolicy: { softWeeklyMinutes: 600, hardWorkWeeklyMinutes: 900 } }),
  ],
  [
    'org policy above ceiling',
    bad({ orgPolicy: { softWeeklyMinutes: 2400, hardWorkWeeklyMinutes: 2400 } }),
  ],
  ['survey count undefined', withBooking({ pendingSurveyCount: undefined })],
  ['survey count NaN', withBooking({ pendingSurveyCount: Number.NaN })],
  ['survey count negative', withBooking({ pendingSurveyCount: -1 })],
  ['booking missing', bad({ booking: undefined })],
  ['assignments missing', withBooking({ assignments: undefined })],
  [
    'assignment with NaN time',
    withBooking({ assignments: [{ slotPath: 'a', startsAt: Number.NaN, endsAt: 5, minutes: 1 }] }),
  ],
  ['now NaN', bad({ now: Number.NaN })],
  ['now Infinity', bad({ now: Number.POSITIVE_INFINITY })],
  ['now missing', bad({ now: undefined })],
  ['event start NaN', withEvent({ startsAt: Number.NaN })],
  ['event status unknown', withEvent({ status: 'open' })],
  ['slot start NaN', withSlot({ startsAt: Number.NaN })],
  ['slot inverted', withSlot({ startsAt: START + 1000, endsAt: START })],
  ['slot empty', withSlot({ endsAt: START })],
  ['slot longer than 14 days', withSlot({ endsAt: START + 15 * 86_400_000 })],
  ['slot state unknown', withSlot({ state: 'taken' })],
  ['hold until NaN', withSlot({ holdBy: 'w2', holdUntil: Number.NaN })],
  ['time zone invalid', bad({ timeZone: 'Nowhere/City' })],
  ['member flag missing', bad({ isActiveMember: undefined })],
  ['worker id empty', bad({ workerId: '' })],
  ['survey flag not boolean', bad({ surveysEnabled: 'yes' })],
  ['mode unknown', bad({ mode: 'skip' })],
  ['input null', null],
];

it('[R-CLM-030] every bad probe throws INVALID_INPUT', () => {
  for (const [name, input] of PROBES) {
    let code = 'DID NOT THROW';
    try {
      checkEligibility(input as EligibilityInput);
    } catch (e) {
      code = isRulesError(e) ? e.code : `UNTYPED ${String(e)}`;
    }
    expect(code, name).toBe('INVALID_INPUT');
  }
});

const BAD_BUSY = [
  null,
  { kind: 'daily' },
  { kind: 'once', startsAt: START, endsAt: START },
  { kind: 'once', startsAt: Number.NaN, endsAt: START },
  weekly({ isoWeekday: 0 }),
  weekly({ isoWeekday: 8 }),
  weekly({ isoWeekday: 1.5 }),
  weekly({ weekday: 3, isoWeekday: undefined }),
  weekly({ startMinute: 600, endMinute: 600 }),
  weekly({ startMinute: 700, endMinute: 600 }),
  weekly({ endMinute: 1441 }),
  weekly({ startMinute: -1 }),
  weekly({ firstDate: '03/10/2027' }),
  weekly({ lastDate: 5 }),
];

it('[R-CLM-030] a malformed busy block throws INVALID_INPUT instead of being skipped', () => {
  for (const block of BAD_BUSY) {
    expect(() => checkEligibility(withBooking({ busy: [block] })), JSON.stringify(block)).toThrow(
      expect.objectContaining({ code: 'INVALID_INPUT' }),
    );
  }
});

it('an absent surveysEnabled flag means surveys are off', () => {
  const noFlag = { ...baseInput(), booking: { ...emptyBooking, pendingSurveyCount: 2 } } as Record<
    string,
    unknown
  >;
  delete noFlag['surveysEnabled'];
  expect(checkEligibility(noFlag as never)).toMatchObject({ ok: true });
});

it('[R-HRS-037] org limit above the default ceiling is rejected unless the caller supplies a higher ceiling', () => {
  const org = { softWeeklyMinutes: 1800, hardWorkWeeklyMinutes: 1800, workweekStartDay: 1 };
  expect(() => checkEligibility(bad({ orgPolicy: org }))).toThrow(
    expect.objectContaining({
      code: 'INVALID_INPUT',
      message: 'An hour limit is above the platform ceiling.',
    }),
  );
  expect(checkEligibility(bad({ orgPolicy: org, hourCeilingMinutes: 1800 }))).toMatchObject({
    ok: true,
  });
});
});
