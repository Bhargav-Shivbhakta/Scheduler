import { afterTerm, requireDate } from './access-time';
import { localDateKey } from './access-zone';
import { orgPath } from './paths';
import type { IdentityDeps } from './ports';
import type { WorkerAccess } from './types';

/** What the composition root knows and the engine cannot read: the org's terms (last day, org zone). */
export interface TermLimit {
  /** The last day of the term that includes this org-zone date, or null when no term does. */
  termEndOn(date: string): Promise<string | null>;
  /** The last day of a term by its ID, or null when it is not set up. */
  termEndById(termId: string): Promise<string | null>;
}

/** Days after the term end that a regular worker may be extended into, when the org sets none (Legal prefers 30). */
export const DEFAULT_GRACE_DAYS = 30;
const MAX_GRACE_DAYS = 90;

/** The org's own grace days (`policy/access.graceDaysAfterTerm`), so it can change without a code change. */
export async function graceDays(deps: IdentityDeps, orgId: string): Promise<number> {
  const doc = await deps.tx.get<{ graceDaysAfterTerm?: unknown }>(
    `${orgPath(orgId)}/policy/access`,
  );
  const v = doc?.graceDaysAfterTerm;
  if (v === undefined) return DEFAULT_GRACE_DAYS;
  if (!Number.isSafeInteger(v) || (v as number) < 0 || (v as number) > MAX_GRACE_DAYS)
    throw new Error('RECORD_INVALID: access policy');
  return v as number;
}

const plusDays = (date: string, n: number): string =>
  new Date(Date.parse(`${date}T12:00:00Z`) + n * 86_400_000).toISOString().slice(0, 10);

/**
 * The latest end this membership may have (P-68, Legal LB-1), anchored to the person's OWN term:
 * a temporary worker, the last day of the term that holds their start; a regular worker, the end
 * of the latest term they are rostered on plus the org's grace days. Null: no term to anchor to.
 */
// @rule R-ACC-039
export async function ceilingFor(
  deps: IdentityDeps,
  orgId: string,
  limit: TermLimit,
  access: WorkerAccess,
  zone: string,
): Promise<string | null> {
  if (access.kind === 'temporary') {
    const end = await limit.termEndOn(localDateKey(Date.parse(access.startsAt), zone));
    return end === null ? null : requireDate(end, 'term end');
  }
  let latest: string | null = null;
  for (const id of access.termIds) {
    const end = await limit.termEndById(id);
    if (end !== null && (latest === null || end > latest)) latest = requireDate(end, 'term end');
  }
  return latest === null ? null : plusDays(latest, await graceDays(deps, orgId));
}

/** Refuses a date after the ceiling, naming the latest allowed date. */
export function refuseBeyond(
  date: string,
  latest: string | null,
  kind: WorkerAccess['kind'],
): void {
  if (latest === null || date > latest) throw afterTerm(latest, kind);
}
