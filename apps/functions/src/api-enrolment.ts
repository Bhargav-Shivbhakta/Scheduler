import { confirmEnrolmentFor, enrolmentStatusFor } from '@scheduler/engine-booking';
import { IdentityError } from '@scheduler/engine-identity';
import { readInput, session, text } from './api-common';
import type { ApiRuntimes } from './api-common';

/** The session first, then the input (as the attendance handlers do); a records-only one is refused. */
async function ownSession(rawToken: unknown, rt: ApiRuntimes) {
  const ctx = await session(rawToken, rt);
  if (ctx.recordsOnly === true)
    throw new IdentityError('NOT_AUTHORIZED', 'You do not have access to this.');
  return ctx;
}

/**
 * Callable `enrolment.confirm` (R-EXM-045): the caller's own "I'm not enrolled in this course this
 * term" yes, for a full offering path and its term, without a claim. A walk-in a host recorded
 * at the door gives it here. It stores the claim path's document, so there is one source of
 * truth; a repeat answers `existing: true`. A records-only session may not write it (R-ACC-038).
 */
// @rule R-ACC-038
export async function enrolmentConfirm(rawToken: unknown, data: unknown, rt: ApiRuntimes) {
  const ctx = await ownSession(rawToken, rt);
  const input = readInput(data, ['offeringPath', 'termId']);
  const r = await confirmEnrolmentFor(
    ctx,
    text(input['offeringPath']),
    input['termId'],
    rt.booking,
  );
  return { existing: r.existing };
}

/**
 * Callable `enrolment.status` (R-EXM-046): the course name, the term and whether the caller's own
 * yes is on file, for the confirm page. The same checks as `enrolment.confirm`, and a records-only
 * session is refused. The read is logged as a `self` disclosure.
 */
// @rule R-ACC-038
export async function enrolmentStatus(rawToken: unknown, data: unknown, rt: ApiRuntimes) {
  const ctx = await ownSession(rawToken, rt);
  const input = readInput(data, ['offeringPath', 'termId']);
  return enrolmentStatusFor(ctx, text(input['offeringPath']), input['termId'], rt.booking);
}
