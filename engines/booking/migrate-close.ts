import type { BookingTx } from './ports';
import { closeOf } from './slot-port';
import { parseEventPath, slotsOf } from './paths';
import { MAX_ATTENDANCE_SLOTS } from './types';
import { recordInvalid } from './errors';
import { iso, nowMs } from './validate';

const isTime = (v: unknown): v is string => typeof v === 'string' && !Number.isNaN(Date.parse(v));

/**
 * One-time migration for slots written before `checkInClosesAt` was required (R-CHK-040): sets it
 * to the base close (10 minutes after the start, never past the end). A slot that already has it,
 * or has no readable times, is left alone (the second is counted as invalid, never guessed).
 * Safe to run twice. Returns how many slots it filled.
 */
// @rule R-CHK-040
export async function backfillCheckInCloses(
  tx: Pick<BookingTx, 'list' | 'set'>,
  eventPath: string,
  now: () => Date,
): Promise<number> {
  parseEventPath(eventPath);
  const rows = await tx.list<Record<string, unknown>>(slotsOf(eventPath));
  if (rows.length > MAX_ATTENDANCE_SLOTS) throw recordInvalid('event');
  let filled = 0;
  for (const row of rows) {
    const s = row.data;
    if (isTime(s['checkInClosesAt'])) continue;
    if (!isTime(s['startsAt']) || !isTime(s['endsAt'])) throw recordInvalid('slot');
    const version = typeof s['version'] === 'number' ? s['version'] : 0;
    const at = iso(nowMs(now));
    tx.set(`${slotsOf(eventPath)}/${row.id}`, {
      ...s,
      checkInClosesAt: closeOf(s['startsAt'], s['endsAt']),
      version: version + 1,
      updatedAt: at,
      updatedBy: 'system',
    });
    filled += 1;
  }
  return filled;
}
