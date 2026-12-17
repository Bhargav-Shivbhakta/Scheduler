import { checkEligibility } from './eligibility';
import type { Eligibility } from './eligibility';
import { DEFAULT_ORG_POLICY, DEFAULT_UNIT_POLICY } from './policy';
import { requiredSlots } from './staffing';
import { creditMinutesFor, lockTimeFor } from './timing';
import { MS_PER_DAY, MS_PER_MINUTE } from './types';
import type { AssignmentView, BookingView, EventView, SlotView, UnitPolicy } from './types';
import { weekKeyFor } from './weeks';

export const ZONE = 'America/Los_Angeles';

export interface FakeEvent {
  readonly view: EventView;
  readonly offeringId: string;
  readonly slots: SlotView[];
  readonly shortNotice: boolean;
  readonly lockAt: number;
}

/** Posts an event the way the calendar flow does: tier slots, credit, lock time, open on lock. */
export function postEvent(args: {
  id: string;
  startsAt: number;
  lengthMinutes: number;
  headcount: number;
  rooms?: number;
  extra?: number;
  now: number;
  policy?: UnitPolicy;
  offeringId?: string;
}): FakeEvent {
  const policy = args.policy ?? DEFAULT_UNIT_POLICY;
  const endsAt = args.startsAt + args.lengthMinutes * MS_PER_MINUTE;
  const { lockAt, shortNotice } = lockTimeFor(args.startsAt, args.now, policy);
  const count = requiredSlots(args.headcount, args.rooms ?? 1, args.extra ?? 0, policy);
  const credit = creditMinutesFor(args.startsAt, endsAt, policy);
  const offeringId = args.offeringId ?? `off-${args.id}`;
  const opened = lockAt <= args.now;
  const slots: SlotView[] = Array.from({ length: count }, (_, n) => ({
    path: `events/${args.id}/slots/${n}`,
    state: opened ? 'open' : 'closed',
    offeringId,
    startsAt: args.startsAt,
    endsAt,
    creditMinutes: credit,
    holdBy: null,
    holdUntil: null,
  }));
  const status = opened ? 'locked' : 'scheduled';
  return {
    view: { startsAt: args.startsAt, endsAt, status },
    offeringId,
    slots,
    shortNotice,
    lockAt,
  };
}

export function slotOf(e: FakeEvent, n = 0): SlotView {
  const slot = e.slots[n];
  if (!slot) throw new Error(`event has no slot ${n}`);
  return slot;
}

/** What the lock job does: marks the event locked and opens its slots. */
export function lockEvent(e: FakeEvent): FakeEvent {
  return {
    ...e,
    view: { ...e.view, status: 'locked' },
    slots: e.slots.map((s) => ({ ...s, state: 'open' as const })),
  };
}

/** A worker with a booking record that claims mutate, like the booking engine would. */
export class FakeWorker {
  booking: BookingView;
  allocatedMinutes: number;
  workweekStartDay = 1;

  constructor(
    readonly id: string,
    allocatedMinutes = 600,
    booking?: Partial<BookingView>,
  ) {
    this.allocatedMinutes = allocatedMinutes;
    this.booking = {
      assignments: [],
      busy: [],
      enrolledOfferingIds: [],
      pendingSurveyCount: 0,
      activeHold: null,
      holdsToday: 0,
      holdsDayKey: null,
      ...booking,
    };
  }

  workMinutesInWeekOf(instant: number): number {
    const week = weekKeyFor(instant, ZONE, this.workweekStartDay);
    return this.booking.assignments
      .filter((a) => weekKeyFor(a.startsAt, ZONE, this.workweekStartDay) === week)
      .reduce((sum, a) => sum + a.minutes, 0);
  }

  /** Checks a claim; on success it records the assignment (the over-cap request is not applied). */
  claim(
    event: FakeEvent,
    slot: SlotView,
    now: number,
    mode?: 'claim' | 'approval',
    timeZone = ZONE,
  ): Eligibility {
    const result = checkEligibility({
      workerId: this.id,
      isActiveMember: true,
      access: { startsAt: 0, endsAt: Number.MAX_SAFE_INTEGER },
      booking: this.booking,
      slot,
      event: event.view,
      unitPolicy: DEFAULT_UNIT_POLICY,
      orgPolicy: { ...DEFAULT_ORG_POLICY, workweekStartDay: this.workweekStartDay },
      ledger: {
        allocatedMinutes: this.allocatedMinutes,
        workMinutes: this.workMinutesInWeekOf(slot.startsAt),
      },
      timeZone,
      now,
      surveysEnabled: true,
      ...(mode ? { mode } : {}),
    });
    if (result.ok && !result.needsOverCapRequest) this.assign(slot);
    return result;
  }

  assign(slot: SlotView): void {
    const a: AssignmentView = {
      slotPath: slot.path,
      unitId: `unit-of-${slot.path.split('/')[1] ?? ''}`,
      eventId: slot.path.split('/')[1] ?? '',
      startsAt: slot.startsAt,
      endsAt: slot.endsAt,
      minutes: slot.creditMinutes,
    };
    this.booking = { ...this.booking, assignments: [...this.booking.assignments, a] };
  }
}

export const DAY = MS_PER_DAY;
