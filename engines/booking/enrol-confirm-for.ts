import { BookingError, invalidInput } from './errors';
import { checkCtx, requireUnitRole } from './guard';
import { storeConfirmation } from './enrol-confirm';
import type { ConfirmResult } from './enrol-confirm';
import type { Ctx } from '../identity';
import type { BookingRuntime, TxScope } from './ports';
import { withRetry } from './retry';
import { hasPendingWalkIn, termStateOf } from './enrol-grace';
import { asRecord, isId, nowMs } from './validate';

const OFFERING =
  /^orgs\/([A-Za-z0-9_-]{1,64})\/units\/([A-Za-z0-9_-]{1,64})\/offerings\/([A-Za-z0-9_-]{1,64})$/;

export interface OfferingRef {
  readonly orgId: string;
  readonly unitId: string;
  readonly offeringId: string;
  readonly termId: string;
}

/** The full offering path and term, checked for shape and for the caller's worker role in its unit. */
export function parseOfferingRef(ctx: Ctx, offeringPath: unknown, termId: unknown): OfferingRef {
  const m = typeof offeringPath === 'string' ? OFFERING.exec(offeringPath) : null;
  if (m === null || !isId(termId)) throw invalidInput('The request is not valid.');
  const [, orgId, unitId, offeringId] = m as unknown as [string, string, string, string];
  requireUnitRole(ctx, `orgs/${orgId}/units/${unitId}`, 'worker');
  return { orgId, unitId, offeringId, termId };
}

/** The offering for this term, which must be the current one, or just ended with a walk-in waiting (R-EXM-047). */
export async function loadCurrentOffering(scope: TxScope, ref: OfferingRef, pid: string) {
  const { orgId, unitId, offeringId, termId } = ref;
  const path = `orgs/${orgId}/units/${unitId}/offerings/${offeringId}`;
  const offering = asRecord(await scope.tx.get<unknown>(path));
  if (offering === undefined || offering['termId'] !== termId)
    throw invalidInput('This course is not in this term.');
  const term = asRecord(await scope.tx.get<unknown>(`orgs/${orgId}/terms/${termId}`));
  const profile = asRecord(await scope.tx.get<unknown>(`orgs/${orgId}/public/profile`));
  const zone = profile?.['timezone'];
  if (typeof zone !== 'string') throw invalidInput('The organization time zone is not set.');
  const state = termStateOf(term, nowMs(scope.now), zone);
  const grace = state === 'just_ended' && (await hasPendingWalkIn(scope, ref, pid));
  if (term === undefined || (state !== 'current' && !grace))
    throw new BookingError('INVALID_INPUT', 'This term is not the current one.');
  return { offering, term };
}

/**
 * The person's own "I'm not enrolled" yes for one offering and term, without a claim (R-EXM-045).
 * A walk-in a host recorded at the door needs it before approval, and has no claim to carry it.
 * The offering path is full and checked: the caller must be a worker of its unit and in its
 * organization, the offering must exist for this term, and the term must be the current one.
 * It stores the same document at the same path as the claim path, so there is one source of
 * truth; a repeat returns `existing` and writes and audits nothing.
 */
// @rule R-EXM-045
export async function confirmEnrolmentFor(
  rawCtx: unknown,
  offeringPath: string,
  termId: unknown,
  runtime: BookingRuntime,
): Promise<ConfirmResult> {
  const ctx = checkCtx(rawCtx);
  const ref = parseOfferingRef(ctx, offeringPath, termId);
  return withRetry(runtime, async (scope) => {
    await loadCurrentOffering(scope, ref, ctx.pid);
    return storeConfirmation(scope, ctx, ref);
  });
}
