import { overlapsBusy, overlaps } from './busy';
import { MS_PER_MINUTE } from './types';
import type { BookingView, EventView, OrgPolicy, SlotView, UnitPolicy, WeekLedger } from './types';
import { localDateKey } from './zone';
import { weekKeyFor } from './weeks';

export type EligibilityReason =
  | 'EVENT_CHANGING'
  | 'EVENT_NOT_LOCKED'
  | 'EVENT_STARTED'
  | 'SLOT_NOT_OPEN'
  | 'HOLD_BY_OTHER'
  | 'NOT_MEMBER'
  | 'ACCESS_NOT_STARTED'
  | 'ACCESS_ENDS'
  | 'ENROLLED_IN_OFFERING'
  | 'TIME_CONFLICT'
  | 'WEEKLY_CAP'
  | 'DAILY_CAP'
  | 'HOUR_CAP_HARD'
  | 'SURVEY_PENDING';

/** The worker's access window: `startsAt` inclusive, `endsAt` exclusive, both epoch milliseconds (P-49). */
export interface AccessWindowView {
  readonly startsAt: number;
  readonly endsAt: number;
}

export interface EligibilityInput {
  readonly workerId: string;
  readonly isActiveMember: boolean;
  /** Required: a claim is refused unless the whole credited shift falls inside it (R-CLM-040). */
  readonly access: AccessWindowView;
  readonly booking: BookingView;
  readonly slot: SlotView;
  readonly event: EventView;
  readonly unitPolicy: UnitPolicy;
  readonly orgPolicy: OrgPolicy;
  readonly ledger: WeekLedger;
  readonly timeZone: string;
  readonly now: number;
  /** Platform ceiling for the org hour limits; default 1200 (decision T-20). */
  readonly hourCeilingMinutes?: number;
  /** The survey feature flag for the organization; with it off, surveys never block. */
  readonly surveysEnabled?: boolean;
  /** `approval` re-runs every check except the soft hour limit (coordinator approval). */
  readonly mode?: 'claim' | 'approval';
}

/** An interval widened by the paid buffer on both sides (decision T-18). */
function widen(i: { startsAt: number; endsAt: number }, bufferMinutes: number) {
  const pad = bufferMinutes * MS_PER_MINUTE;
  return { startsAt: i.startsAt - pad, endsAt: i.endsAt + pad };
}

export type Check = (i: EligibilityInput) => EligibilityReason | null;

// @rule R-EXM-016, R-EXM-021, R-CLM-012
export const eventCheck: Check = ({ event, now }) => {
  if (event.status === 'changing') return 'EVENT_CHANGING';
  if (event.status !== 'locked') return 'EVENT_NOT_LOCKED';
  return now >= event.startsAt ? 'EVENT_STARTED' : null;
};

// @rule R-CLM-012
export const slotCheck: Check = ({ slot, workerId, now }) => {
  if (slot.state !== 'open') return 'SLOT_NOT_OPEN';
  const heldByOther = slot.holdBy !== null && slot.holdBy !== workerId;
  const stillHeld = slot.holdUntil === null || slot.holdUntil > now;
  return heldByOther && stillHeld ? 'HOLD_BY_OTHER' : null;
};

// @rule R-CLM-002
export const memberCheck: Check = ({ isActiveMember }) => (isActiveMember ? null : 'NOT_MEMBER');

/** The credited shift: it starts with the slot and lasts the longer of the slot and its credit. */
function creditedEnd(slot: SlotView): number {
  return Math.max(slot.endsAt, slot.startsAt + slot.creditMinutes * MS_PER_MINUTE);
}

/**
 * A shift must start and finish while access is open (TP-07). Equal to `endsAt` is allowed
 * (the end is exclusive for access, but a shift that ends exactly then has finished).
 */
// @rule R-CLM-040
export const accessCheck: Check = ({ access, slot }) => {
  if (slot.startsAt < access.startsAt) return 'ACCESS_NOT_STARTED';
  return creditedEnd(slot) > access.endsAt ? 'ACCESS_ENDS' : null;
};

// @rule R-CLM-005
export const enrollmentCheck: Check = ({ booking, slot }) =>
  booking.enrolledOfferingIds.includes(slot.offeringId) ? 'ENROLLED_IN_OFFERING' : null;

// @rule R-CLM-003, R-CLM-004, R-CLM-022, R-CLM-025
export const conflictCheck: Check = ({ booking, slot, timeZone, unitPolicy }) => {
  const own = unitPolicy.bufferMinutes;
  const wide = widen(slot, own);
  const clash = booking.assignments.some((a) => overlaps(wide, widen(a, a.bufferMinutes ?? own)));
  return clash || overlapsBusy(slot, booking.busy, timeZone, own) ? 'TIME_CONFLICT' : null;
};

// @rule R-CLM-006, R-CLM-010, R-HRS-039
export const weeklyCapCheck: Check = ({ booking, slot, unitPolicy, orgPolicy, timeZone }) => {
  const start = orgPolicy.workweekStartDay;
  const week = weekKeyFor(slot.startsAt, timeZone, start);
  const held = booking.assignments.filter((a) => weekKeyFor(a.startsAt, timeZone, start) === week);
  return held.length >= unitPolicy.weeklyClaimCap ? 'WEEKLY_CAP' : null;
};

// @rule R-CLM-007
export const dailyCapCheck: Check = ({ booking, slot, unitPolicy, timeZone }) => {
  const day = localDateKey(slot.startsAt, timeZone);
  const held = booking.assignments.filter((a) => localDateKey(a.startsAt, timeZone) === day);
  return held.length >= unitPolicy.dailyShiftCap ? 'DAILY_CAP' : null;
};

// @rule R-HRS-034
export const hardHourCheck: Check = ({ ledger, slot, orgPolicy }) =>
  ledger.workMinutes + slot.creditMinutes > orgPolicy.hardWorkWeeklyMinutes
    ? 'HOUR_CAP_HARD'
    : null;

// @rule R-CLM-011, R-SRV-007
export const surveyCheck: Check = ({ booking, surveysEnabled }) =>
  surveysEnabled === true && booking.pendingSurveyCount > 0 ? 'SURVEY_PENDING' : null;
