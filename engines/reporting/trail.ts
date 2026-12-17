import { record, recordRead } from '../audit';
import type { Disclosure, DisclosurePurpose } from '../audit';
import type { Ctx } from '../identity';
import type { ReportScope } from './ports';

/** The only fields a report audit entry or event may carry: paths, keys and dates. Never a name, hours or a count. */
const FIELDS: ReadonlySet<string> = new Set([
  'kind',
  'period',
  'unitPath',
  'periodPart',
  'periodPart.weekKey',
  'periodPart.monthKey',
  'monthKey',
  'deadlineDate',
]);
export const allowReportField = (path: string): boolean => FIELDS.has(path);

export type ReadResult<T> =
  { readonly ok: true; readonly value: T } | { readonly ok: false; readonly error: Error };

/** Call AFTER the transaction has committed: the value, or the refusal. */
export function unwrapRead<T>(r: ReadResult<T>): T {
  if (!r.ok) throw r.error;
  return r.value;
}

type Trail = Pick<ReportScope, 'auditTx' | 'now' | 'newId'>;

/** A refused read is returned, not thrown, so its audit entry commits (R13-3, checklist 16). */
export async function refuse(
  scope: Trail,
  ctx: Ctx,
  target: string,
  categories: readonly string[],
  error: Error,
) {
  const own = target.startsWith(`orgs/${ctx.orgId}/`);
  const entry = {
    actorId: ctx.pid,
    action: 'read.denied',
    target: own ? target : `orgs/${ctx.orgId}`,
    categories,
  };
  await record(scope.auditTx, ctx.orgId, entry, { ...scope, allowField: allowReportField });
  return { ok: false, error } as const;
}

/** Who may read a summary as a school official, and why (R13-3). */
export function officialDisclosure(
  ctx: Ctx,
  people: readonly string[],
  purpose: DisclosurePurpose,
  categories: readonly string[],
): Disclosure {
  return {
    subjectIds: [...new Set(people)],
    recipient: ctx.pid,
    recipientKind: 'school_official',
    basis: 'legitimate_educational_interest',
    purpose,
    categories: [...categories],
  };
}

/** A worker reading their own summary (`self`, own record, inspection). */
export function ownDisclosure(ctx: Ctx, categories: readonly string[]): Disclosure {
  return {
    subjectIds: [ctx.pid],
    recipient: ctx.pid,
    recipientKind: 'self',
    basis: 'own_record',
    purpose: 'inspection',
    categories: [...categories],
  };
}

/**
 * Logs a read in the caller's transaction: a disclosure naming every person returned, or, when
 * the result names nobody (nothing personal was read), a plain `report.read` entry.
 */
// @rule R-RPT-004
// @rule R-RPT-013
export async function logRead(
  scope: Trail,
  ctx: Ctx,
  target: string,
  disclosure: Disclosure,
  plain: { readonly kind: string; readonly period: string },
): Promise<void> {
  if (disclosure.subjectIds.length > 0) {
    await recordRead(scope.auditTx, ctx, target, disclosure, scope);
    return;
  }
  const entry = {
    actorId: ctx.pid,
    action: 'report.read',
    target,
    after: { kind: plain.kind, period: plain.period },
    categories: disclosure.categories,
  };
  await record(scope.auditTx, ctx.orgId, entry, { ...scope, allowField: allowReportField });
}
