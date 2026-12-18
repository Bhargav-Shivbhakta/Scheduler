import type { Ctx } from '../identity';
import { checkCtx, requireUnitRole } from './guard';
import { BookingError, invalidInput, recordInvalid } from './errors';
import type { Env } from './load';
import { parseEventPath, personPathOf, unitPathOf } from './paths';
import type { BookingRuntime, ReadOnlyTx, TxScope } from './ports';
import { withRetry } from './retry';
import { writeAuditOnly } from './trail';
import { asRecord, isId, iso, nowMs } from './validate';

/** The wording version of the "I'm not enrolled in this course" question (P-42, TR-12). */
export const ENROL_TEXT_VERSION = 'enrol-v1';
/** The retention category of the confirmation: an education record of its owner (TR-11). */
export const ENROL_CATEGORY = 'enrolmentConfirmation';

/** `orgs/{o}/people/{p}/enrolmentConfirmations/{offeringId}__{termId}`: the person's own, owner-only. */
export const confirmationPathOf = (orgId: string, pid: string, offering: string, term: string) =>
  `${personPathOf(orgId, pid)}/enrolmentConfirmations/${offering}__${term}`;

/**
 * A stored confirmation must name this offering and term and carry the one text version the
 * server knows; an unknown version is refused, never trusted (TR-12).
 */
function parseConfirmation(raw: unknown, offeringId: string, termId: string): void {
  const d = asRecord(raw);
  if (d?.['textVersion'] !== undefined && d['textVersion'] !== ENROL_TEXT_VERSION)
    throw invalidInput('The confirmation text version is not known.');
  const ok =
    d !== undefined &&
    d['offeringId'] === offeringId &&
    d['termId'] === termId &&
    d['category'] === ENROL_CATEGORY &&
    typeof d['confirmedAt'] === 'string';
  if (!ok) throw recordInvalid('confirmation');
}

/**
 * P-42, enforced by the server: the caller's own confirmation for this offering and term must
 * exist. Called after Rules' imported-enrolment block, so an enrolled worker is refused first and
 * never asked the question. Only the caller's own document is read.
 */
// @rule R-API-001
export async function requireEnrolConfirmation(
  tx: ReadOnlyTx,
  env: Pick<Env, 'ref' | 'slot' | 'offering'>,
  pid: string,
): Promise<void> {
  const { orgId } = env.ref;
  const path = confirmationPathOf(orgId, pid, env.slot.offeringId, env.offering.termId);
  const raw = await tx.get<unknown>(path);
  if (raw === undefined)
    throw new BookingError(
      'NOT_ENROLLED_CONFIRMATION_REQUIRED',
      'Confirm that you are not enrolled in this course this term.',
    );
  parseConfirmation(raw, env.slot.offeringId, env.offering.termId);
}

export interface ConfirmResult {
  readonly path: string;
  /** True when the confirmation was already stored and nothing was written. */
  readonly existing: boolean;
}

/**
 * Saves "I'm not enrolled in this course this term" for the caller (a yes only), in its own
 * transaction so it survives a lost claim race. A repeat writes nothing and no second audit entry.
 */
// @rule R-API-002
export async function confirmEnrolment(
  rawCtx: unknown,
  eventPath: string,
  runtime: BookingRuntime,
): Promise<ConfirmResult> {
  const ctx = checkCtx(rawCtx);
  const ref = parseEventPath(eventPath);
  requireUnitRole(ctx, unitPathOf(ref.orgId, ref.unitId), 'worker');
  return withRetry(runtime, async (scope) => {
    const event = asRecord(await scope.tx.get<unknown>(eventPath));
    const offeringId = event?.['offeringId'];
    if (!isId(offeringId)) throw invalidInput('This event does not exist.');
    const offering = asRecord(
      await scope.tx.get<unknown>(`${unitPathOf(ref.orgId, ref.unitId)}/offerings/${offeringId}`),
    );
    const termId = offering?.['termId'];
    if (!isId(termId)) throw invalidInput('The offering does not exist.');
    return storeConfirmation(scope, ctx, { orgId: ref.orgId, offeringId, termId });
  });
}

/** Writes the caller's own yes once, with its one audit entry; a repeat writes nothing. */
export async function storeConfirmation(
  scope: TxScope,
  ctx: Ctx,
  k: { readonly orgId: string; readonly offeringId: string; readonly termId: string },
): Promise<ConfirmResult> {
  const { orgId, offeringId, termId } = k;
  const path = confirmationPathOf(orgId, ctx.pid, offeringId, termId);
  if ((await scope.tx.get<unknown>(path)) !== undefined) return { path, existing: true };
  const at = iso(nowMs(scope.now));
  scope.tx.set(path, {
    offeringId,
    termId,
    confirmedAt: at,
    textVersion: ENROL_TEXT_VERSION,
    category: ENROL_CATEGORY,
  });
  await writeAuditOnly(scope, orgId, {
    actorId: ctx.pid,
    action: 'enrolment.confirmed',
    target: path,
    subjectId: ctx.pid,
    categories: [ENROL_CATEGORY],
    after: { offeringId, termId },
  });
  return { path, existing: false };
}
