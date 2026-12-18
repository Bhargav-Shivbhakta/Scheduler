import { BookingError, invalidInput } from './errors';
import { checkCtx, requireUnitRole } from './guard';
import { storeConfirmation } from './enrol-confirm';
import type { ConfirmResult } from './enrol-confirm';
import type { BookingRuntime } from './ports';
import { withRetry } from './retry';
import { asRecord, isId, nowMs } from './validate';

const OFFERING =
  /^orgs\/([A-Za-z0-9_-]{1,64})\/units\/([A-Za-z0-9_-]{1,64})\/offerings\/([A-Za-z0-9_-]{1,64})$/;

/** The org-zone calendar day of an instant, as `2027-03-10`. */
const dayIn = (ms: number, zone: string): string =>
  new Intl.DateTimeFormat('en-CA', {
    timeZone: zone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(new Date(ms));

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
  const m = typeof offeringPath === 'string' ? OFFERING.exec(offeringPath) : null;
  if (m === null || !isId(termId)) throw invalidInput('The request is not valid.');
  const [, orgId, unitId, offeringId] = m as unknown as [string, string, string, string];
  requireUnitRole(ctx, `orgs/${orgId}/units/${unitId}`, 'worker');
  return withRetry(runtime, async (scope) => {
    const offering = asRecord(await scope.tx.get<unknown>(offeringPath));
    if (offering === undefined || offering['termId'] !== termId)
      throw invalidInput('This course is not in this term.');
    const term = asRecord(await scope.tx.get<unknown>(`orgs/${orgId}/terms/${termId}`));
    const profile = asRecord(await scope.tx.get<unknown>(`orgs/${orgId}/public/profile`));
    const zone = profile?.['timezone'];
    if (typeof zone !== 'string') throw invalidInput('The organization time zone is not set.');
    const today = dayIn(nowMs(scope.now), zone);
    const current =
      typeof term?.['startsOn'] === 'string' &&
      typeof term['endsOn'] === 'string' &&
      term['startsOn'] <= today &&
      today <= term['endsOn'];
    if (!current) throw new BookingError('INVALID_INPUT', 'This term is not the current one.');
    return storeConfirmation(scope, ctx, { orgId, offeringId, termId });
  });
}
