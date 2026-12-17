import { accessError, invalidInput, recordInvalid } from './errors';
import { MAX_ACCESS_TERMS, parseWorkerAccess } from './access-window';
import { endExclusive, orgZone, requireDate, addDays } from './access-time';
import { orgPath } from './paths';
import type { IdentityDeps } from './ports';
import type { MembershipDoc, WorkerAccess } from './types';

/** `orgs/{o}/units/{u}/terms/{t}`: what the unit sets for one term (T2-014). */
export const unitTermPath = (orgId: string, unitId: string, termId: string): string =>
  `${orgPath(orgId)}/units/${unitId}/terms/${termId}`;

/** The most days after a term's last day that access may be set to run (CEO to decide; Legal prefers 30). */
export const MAX_DAYS_AFTER_TERM = 60;

export interface UnitTermDoc {
  /** The last day workers of this term may work, `YYYY-MM-DD`. Set by the unit admin, never defaulted. */
  readonly workerAccessEndsOn?: string;
}

/** The term's access end as an exclusive instant, or ACCESS_END_UNSET when the unit has not set it. */
// @rule R-ACC-031
export async function termAccessEnd(
  deps: IdentityDeps,
  orgId: string,
  unitId: string,
  termId: string,
): Promise<string> {
  const doc = await deps.tx.get<UnitTermDoc>(unitTermPath(orgId, unitId, termId));
  if (doc?.workerAccessEndsOn === undefined)
    throw accessError(
      'ACCESS_END_UNSET',
      'Set the date worker access ends for this term before you commit the roster.',
    );
  const endsOn = requireDate(doc.workerAccessEndsOn, 'access end');
  return endExclusive(endsOn, await orgZone(deps, orgId));
}

const later = (a: string, b: string): string => (a >= b ? a : b);

/**
 * The window a roster commit gives a worker (P-49 (1)). A new or returning worker starts now. An
 * open worker keeps their start and gets the later of the two ends, and a Fall then Spring roster
 * keeps the Spring end. A coordinator's temporary window becomes a term window when the roster
 * names them. `noticeSentFor` is cleared only when the end moved.
 */
export function rosterAccess(
  current: MembershipDoc | undefined,
  term: { readonly termId: string; readonly endsAt: string },
  nowIso: string,
): WorkerAccess {
  const open = current?.active === true && current.roles.includes('worker');
  if (!open) {
    if (term.endsAt <= nowIso)
      throw invalidInput('The access end for this term has already passed.');
    return {
      startsAt: nowIso,
      endsAt: term.endsAt,
      kind: 'term',
      termIds: [term.termId],
      setBy: 'import',
      noticeSentFor: null,
    };
  }
  const old = parseWorkerAccess(current.workerAccess);
  const endsAt = later(old.endsAt, term.endsAt);
  const termIds = [...new Set([...old.termIds, term.termId])];
  if (termIds.length > MAX_ACCESS_TERMS) throw recordInvalid('membership access window');
  return {
    ...old,
    endsAt,
    kind: 'term',
    termIds,
    setBy: 'import',
    noticeSentFor: endsAt === old.endsAt ? old.noticeSentFor : null,
  };
}

/**
 * Checks a term end the unit admin sets: on or after the last day of any event in the unit and
 * term (finals are covered, IM-18) and no later than the term's last day plus 60 days.
 */
export function checkTermEnd(
  endsOn: string,
  limits: { readonly termEndsOn: string; readonly lastEventOn: string | null },
): void {
  const ceiling = addDays(limits.termEndsOn, MAX_DAYS_AFTER_TERM);
  if (endsOn > ceiling) throw invalidInput('The access end is too long after the term ends.');
  if (limits.lastEventOn !== null && endsOn < limits.lastEventOn)
    throw invalidInput('Access must last until the last event of the term.');
}
