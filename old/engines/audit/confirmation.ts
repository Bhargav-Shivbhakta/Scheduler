import type { AuditRecord } from './ports';
import type { PurgeCandidate } from './retention';

/** The retention category of the worker's "not enrolled" yes (P-42, TR-12). */
export const CONFIRMATION_CATEGORY = 'enrolmentConfirmation';

/**
 * A worker's "not enrolled" confirmation as a purge candidate. It supports their claims, so it
 * describes the `bookings` category as well: it is kept at least as long as the booking records,
 * and for ever while either category has no schedule (never defaulted, R-PRV-010). A legal hold on
 * the person or the category holds it. It lists only the person, never the offering or the term.
 */
// @rule R-PRV-026
export function confirmationCandidate(
  path: string,
  createdAt: string,
  pid: string,
): PurgeCandidate {
  return {
    path,
    category: CONFIRMATION_CATEGORY,
    createdAt,
    categories: ['bookings'],
    subjectIds: [pid],
  };
}

/**
 * A worker's "not enrolled" confirmation is seen by that worker only (TR-11, TR-13, LR12-3): an
 * admin's list keeps who, what and when, and loses the target (it names the offering and term) and
 * the before and after values.
 */
// @rule R-API-020
export function ownerOnly(item: AuditRecord): AuditRecord {
  if (!item.categories?.includes(CONFIRMATION_CATEGORY)) return item;
  const { id, actorId, action, unitId, at, reason, subjectIds } = item;
  const categories = item.categories as readonly string[];
  return {
    id,
    actorId,
    action,
    unitId,
    at,
    target: '',
    ...(reason === undefined ? {} : { reason }),
    ...(subjectIds === undefined ? {} : { subjectIds }),
    categories,
  };
}
