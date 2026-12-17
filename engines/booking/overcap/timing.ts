import { MIN_LEAD_MS, REQUEST_HOURS_MS } from './types';
import type { RequestDoc } from './types';

/**
 * P-40 (R-HRS-054): a request lasts until the earlier of 24 hours after it is made and 24 hours
 * before the event starts. With under 60 minutes to that time (exactly 60 is allowed) no request
 * is made: null. The coordinator's reminder falls halfway.
 */
// @rule R-HRS-054
export function windowFor(now: number, startsAt: number) {
  const expiresAt = Math.min(now + REQUEST_HOURS_MS, startsAt - REQUEST_HOURS_MS);
  if (expiresAt - now < MIN_LEAD_MS) return null;
  return { expiresAt, reminderAt: now + Math.floor((expiresAt - now) / 2) };
}

/** A request that can still be decided: not past its expiry (the expiry instant itself is past). */
export const isLive = (expiresAt: number, now: number): boolean => now < expiresAt;

/** Whether a stored request is open (not yet ended). */
export const isOpen = (r: Pick<RequestDoc, 'state'>): boolean =>
  r.state === 'pending' || r.state === 'awaiting_worker';
