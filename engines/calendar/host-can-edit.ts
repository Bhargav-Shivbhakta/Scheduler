import { CORRECTION_MINUTES, MS_PER_MINUTE } from './types';
import type { EventDoc } from './types';

/**
 * Whether a host could still change this exam: before the lock, or inside the 15-minute
 * correction of a short-notice exam, never once cancelled and never once check-in has opened
 * (R-EXM-012, R-EXM-014, R-EXM-032). The same gates the edit itself applies; a screen only reads it.
 */
// @rule R-API-054
export function canHostEdit(
  e: Pick<EventDoc, 'status' | 'lockedAt' | 'lockAt' | 'shortNotice' | 'startsAt'>,
  now: number,
  checkInMinutes: number,
): boolean {
  if (now >= Date.parse(e.startsAt) - checkInMinutes * MS_PER_MINUTE) return false;
  if (e.status === 'scheduled' && e.lockedAt === null) return Date.parse(e.lockAt) > now;
  const since = e.lockedAt === null ? Number.NaN : Date.parse(e.lockedAt);
  return e.shortNotice && e.status === 'locked' && now < since + CORRECTION_MINUTES * MS_PER_MINUTE;
}
