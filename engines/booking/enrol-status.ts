import { recordRead } from '../audit';
import { recordInvalid } from './errors';
import { checkCtx } from './guard';
import { confirmationPathOf } from './enrol-confirm';
import { loadCurrentOffering, parseOfferingRef } from './enrol-confirm-for';
import type { BookingRuntime } from './ports';
import { withRetry } from './retry';

export interface EnrolmentStatus {
  /** The course the question is about, as the course list shows it (`CS 210`). */
  readonly course: string;
  readonly termLabel: string;
  readonly confirmed: boolean;
}

const text = (v: unknown, fallback: string): string =>
  typeof v === 'string' && v !== '' ? v : fallback;

/**
 * What the confirm page needs to name the course and say whether the yes is already on file
 * (R-EXM-046). Same checks as `confirmEnrolmentFor`: a worker of the offering's unit and
 * organization, the offering exists for the term, the term is the current one. It reads only
 * the caller's own confirmation and logs a `self` disclosure.
 */
// @rule R-EXM-046
export async function enrolmentStatusFor(
  rawCtx: unknown,
  offeringPath: string,
  termId: unknown,
  runtime: BookingRuntime,
): Promise<EnrolmentStatus> {
  const ctx = checkCtx(rawCtx);
  const ref = parseOfferingRef(ctx, offeringPath, termId);
  return withRetry(runtime, async (scope) => {
    const { offering, term } = await loadCurrentOffering(scope, ref, ctx.pid);
    const mine = confirmationPathOf(ref.orgId, ctx.pid, ref.offeringId, ref.termId);
    const confirmed = (await scope.tx.get<unknown>(mine)) !== undefined;
    const person = `orgs/${ref.orgId}/people/${ctx.pid}`;
    const disclosure = {
      subjectIds: [ctx.pid],
      recipient: ctx.pid,
      recipientKind: 'self',
      basis: 'own_record',
      purpose: 'inspection',
      categories: ['enrolmentConfirmation'],
    } as const;
    await recordRead(scope.auditTx, ctx, person, disclosure, scope);
    const course = `${text(offering['subject'], '')} ${text(offering['catalog'], '')}`.trim();
    if (course === '') throw recordInvalid('offering');
    return { course, termLabel: text(term['name'], ref.termId), confirmed };
  });
}
