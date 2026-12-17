import { validateBusyBlock } from '../rules';
import type { CalendarTx } from '../calendar';
import { parseBooking } from './docs';
import { invalidInput, viaRules } from './errors';
import { bookingPathOf, parsePersonPath } from './paths';
import type { BookingDoc } from './types';
import { isId } from './validate';

/** What an import may set; the rest of the record is Booking's own. */
export interface ImportedBooking {
  readonly busyIntervals: readonly unknown[];
  readonly enrolledOfferingIds: readonly string[];
}

/** A weekly list of blocks is small; this keeps one record far under the 100 KB limit. */
const MAX_BLOCKS = 400;
const MAX_OFFERINGS = 200;

function cleanImported(imported: ImportedBooking) {
  const { busyIntervals, enrolledOfferingIds } = imported ?? {};
  if (!Array.isArray(busyIntervals) || busyIntervals.length > MAX_BLOCKS)
    throw invalidInput('The blocked times are not valid.');
  if (
    !Array.isArray(enrolledOfferingIds) ||
    enrolledOfferingIds.length > MAX_OFFERINGS ||
    !enrolledOfferingIds.every(isId)
  )
    throw invalidInput('The enrolled courses are not valid.');
  return {
    busy: busyIntervals.map((b) => viaRules(() => validateBusyBlock(b))),
    enrolled: [...new Set(enrolledOfferingIds)].sort(),
  };
}

const EMPTY = {
  assignments: [],
  pendingSurveyCount: 0,
  activeHold: null,
  holdsDayKey: null,
  holdsToday: 0,
  /** Over-20 requests waiting for approval (T2-008): every record carries the list, empty at first. */
  pending: [],
} as const;

// @rule R-IMP-015
/**
 * Creates a person's booking record for a term, or, when it exists, replaces ONLY its
 * `busyIntervals` and `enrolledOfferingIds`: assignments, holds, counts and survey state are kept
 * exactly as they were, so a claim made at the same moment is never overwritten. The person path
 * is `orgs/{o}/people/{p}`. Import calls this for each person; claims are refused until it ran.
 */
export async function createBookingRecord(
  tx: Pick<CalendarTx, 'get' | 'set'>,
  personPath: string,
  termId: unknown,
  imported: ImportedBooking,
  now: () => Date,
): Promise<BookingDoc> {
  const { orgId, pid } = parsePersonPath(personPath);
  if (!isId(termId)) throw invalidInput('The term is not valid.');
  const { busy, enrolled } = cleanImported(imported);
  const path = bookingPathOf(orgId, pid, termId);
  const found = await tx.get<unknown>(path);
  const existing = found === undefined ? undefined : parseBooking(found);
  const record = {
    ...(existing ?? EMPTY),
    busyIntervals: busy,
    enrolledOfferingIds: enrolled,
    version: (existing?.version ?? 0) + 1,
    updatedAt: now().toISOString(),
    updatedBy: 'system',
  } as BookingDoc;
  tx.set(path, record);
  return record;
}
