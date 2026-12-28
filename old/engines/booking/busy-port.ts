import { withoutStale } from './overcap/booking-doc';
import {
  DEFAULT_ORG_POLICY,
  DEFAULT_UNIT_POLICY,
  checkEligibility,
  validateBusyBlock,
} from '../rules';
import type { BusyBlock } from '../rules';
import type { BookingPort, CalendarTx } from '../calendar';
import { parseBooking } from './docs';
import { invalidInput, viaRules } from './errors';
import { bookingCollectionOf, parsePersonPath } from './paths';
import type { BookedSlot, BookingDoc } from './types';
import { iso, nowMs } from './validate';

/** Every booking record of the person (one per term), each with its own document ID. */
async function listRecords(tx: CalendarTx, orgId: string, pid: string) {
  const found = await tx.list<unknown>(bookingCollectionOf(orgId, pid));
  return found.map((f) => ({
    id: f.id,
    path: `${bookingCollectionOf(orgId, pid)}/${f.id}`,
    doc: parseBooking(f.data),
  }));
}

/**
 * Replaces the busy times in every booking record of the worker (busy times belong to the
 * person, not to one term). A person with no booking record yet has nothing to replace; Import
 * builds the record from the stored blocks when it creates it, and claims are refused until then.
 */
async function replaceOwnBusy(
  tx: CalendarTx,
  personPath: string,
  patterns: readonly BusyBlock[],
  at: string,
) {
  const { orgId, pid } = parsePersonPath(personPath);
  if (!Array.isArray(patterns)) throw invalidInput('The blocked times are not valid.');
  const clean = patterns.map((p) => viaRules(() => validateBusyBlock(p)));
  for (const r of await listRecords(tx, orgId, pid)) {
    const next: BookingDoc = {
      ...withoutStale(r.doc, Date.parse(at)),
      busyIntervals: clean,
      version: r.doc.version + 1,
      updatedAt: at,
      updatedBy: pid,
    };
    tx.set(r.path, next);
  }
}

/** Whether `block` (buffer included, T-18) overlaps this assignment, decided by Rules itself. */
// @rule R-CLM-023
function overlaps(block: BusyBlock, a: BookedSlot, timeZone: string, now: number): boolean {
  const verdict = viaRules(() =>
    checkEligibility({
      workerId: 'probe',
      isActiveMember: true,
      // The probe tests busy time only; the access window is checked on the real claim.
      access: { startsAt: 0, endsAt: Number.MAX_SAFE_INTEGER },
      booking: {
        assignments: [],
        busy: [block],
        enrolledOfferingIds: [],
        pendingSurveyCount: 0,
        activeHold: null,
        holdsToday: 0,
        holdsDayKey: null,
      },
      slot: {
        path: a.slotPath,
        state: 'open',
        offeringId: 'probe',
        startsAt: a.startsAt,
        endsAt: a.endsAt,
        creditMinutes: 0,
        holdBy: null,
        holdUntil: null,
      },
      event: { startsAt: a.startsAt, endsAt: a.endsAt, status: 'locked' },
      unitPolicy: { ...DEFAULT_UNIT_POLICY, bufferMinutes: a.bufferMinutes },
      orgPolicy: DEFAULT_ORG_POLICY,
      ledger: { allocatedMinutes: 0, workMinutes: 0 },
      timeZone,
      now,
    }),
  );
  return !verdict.ok && verdict.reason === 'TIME_CONFLICT';
}

/**
 * Paths of future slots the worker holds that the block overlaps. Only committed assignments are
 * read, never busy data written in the same transaction (T-28).
 */
async function heldSlotsOverlapping(
  tx: CalendarTx,
  personPath: string,
  block: BusyBlock,
  timeZone: string,
  now: number,
) {
  const { orgId, pid } = parsePersonPath(personPath);
  const checked = viaRules(() => validateBusyBlock(block));
  const out: string[] = [];
  for (const r of await listRecords(tx, orgId, pid)) {
    for (const a of r.doc.assignments) {
      if (a.startsAt > now && overlaps(checked, a, timeZone, now)) out.push(a.slotPath);
    }
  }
  return out;
}

/** The booking-record side of busy blocks, with the clock injected. */
export function createBookingPort(clock: () => Date): BookingPort {
  return {
    replaceOwnBusy: (tx, person, patterns) =>
      replaceOwnBusy(tx, person, patterns, iso(nowMs(clock))),
    heldSlotsOverlapping: (tx, person, block, zone) =>
      heldSlotsOverlapping(tx, person, block, zone, nowMs(clock)),
  };
}
