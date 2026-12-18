import { confirmEnrolmentFor } from '@scheduler/engine-booking';
import { IdentityError } from '@scheduler/engine-identity';
import { readInput, session, text } from './api-common';
import type { ApiRuntimes } from './api-common';

/**
 * Callable `enrolment.confirm` (R-EXM-045): the caller's own "I'm not enrolled in this course this
 * term" yes, for a full offering path and its term, without a claim. A walk-in a host recorded
 * at the door gives it here. It stores the claim path's document, so there is one source of
 * truth; a repeat answers `existing: true`. A records-only session may not write it (R-ACC-038).
 */
// @rule R-ACC-038
export async function enrolmentConfirm(rawToken: unknown, data: unknown, rt: ApiRuntimes) {
  const input = readInput(data, ['offeringPath', 'termId']);
  const ctx = await session(rawToken, rt);
  if (ctx.recordsOnly === true)
    throw new IdentityError('NOT_AUTHORIZED', 'You do not have access to this.');
  const r = await confirmEnrolmentFor(
    ctx,
    text(input['offeringPath']),
    input['termId'],
    rt.booking,
  );
  return { existing: r.existing };
}
