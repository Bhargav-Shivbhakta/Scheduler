import { invalidInput } from './errors';
import type { BookingTx } from './ports';
import { asRecord, iso, nowMs } from './validate';

/** After this many failed close-out attempts a slot is flagged and left out of the sweep. */
export const MAX_CLOSE_OUT_ATTEMPTS = 3;

export interface CloseOutNote {
  readonly attempts: number;
  readonly blocked: boolean;
}

const SLOT_PATH = /^orgs\/[^/]+\/units\/[^/]+\/events\/[^/]+\/slots\/s[1-9]\d{0,3}$/;

/**
 * Counts one failed close-out attempt on an `assigned` slot and, at the third, sets
 * `closeOutBlocked` so the sweep query leaves it out and it cannot starve later events. Works
 * on the raw document, so a slot that fails validation can still be flagged. Public slot data
 * only: counts and a flag, never a person. Returns undefined when the slot is gone or no longer
 * `assigned` (nothing to count).
 */
export async function noteCloseOutFailure(
  tx: Pick<BookingTx, 'get' | 'set'>,
  slotPath: string,
  now: () => Date,
): Promise<CloseOutNote | undefined> {
  if (!SLOT_PATH.test(slotPath)) throw invalidInput('The slot path is not valid.');
  const slot = asRecord(await tx.get<unknown>(slotPath));
  if (slot === undefined || slot['state'] !== 'assigned') return undefined;
  const seen = slot['closeOutAttempts'];
  const attempts = (typeof seen === 'number' && Number.isInteger(seen) && seen > 0 ? seen : 0) + 1;
  const blocked = attempts >= MAX_CLOSE_OUT_ATTEMPTS;
  const version = typeof slot['version'] === 'number' ? slot['version'] + 1 : 1;
  tx.set(slotPath, {
    ...slot,
    closeOutAttempts: attempts,
    closeOutBlocked: blocked,
    version,
    updatedAt: iso(nowMs(now)),
    updatedBy: 'system',
  });
  return { attempts, blocked };
}
