import { emit, record, type AuditTx, type ChangeEntry } from '@scheduler/engine-audit';
import type { AuditEntry, DomainEvent, IdentityDeps } from '@scheduler/engine-identity';

/** What the handlers get in a transaction: the identity engine's deps plus the audit write port. */
export interface HandlerDeps extends IdentityDeps {
  readonly auditTx: AuditTx;
}

/**
 * Retention categories the identity engine's entries declare (R-PRV-028). An org's retention
 * schedule must name both (or those entries are kept, R-PRV-010):
 * - `identity`: people, roster and membership changes, organization-admin grants, sign-in binding.
 * - `organization`: unit creation and organization activation.
 */
export const IDENTITY_CATEGORY = 'identity';
export const ORGANIZATION_CATEGORY = 'organization';
const ORGANIZATION_ACTIONS = new Set(['unit.create', 'org.activate']);

/** The only fields identity entries and events may carry (the audit engine's allow-list). */
const FIELDS: ReadonlySet<string> = new Set([
  'name',
  'role',
  'roles',
  'previousRoles',
  'active',
  'createdAt',
  'updatedAt',
  'updatedBy',
  'added',
  'changed',
  'unchanged',
  'agreementSignedAt',
  'hecvatRef',
  'orgAdmin',
  'subject',
  'orgId',
  'personId',
  'unitId',
  'consentRecordedAt',
  'erase',
  'version',
  'item',
  // Access windows (T2-014): dates and codes only, never an email or an HR detail.
  'reason',
  'startsAt',
  'endsAt',
  'kind',
  'hrAttested',
  // T2-018 (L18-10): the grading minutes a temporary proctor was added with.
  'gradingMinutesPerWeek',
  'termId',
  'endsOn',
]);
export const allowIdentityField = (path: string): boolean => FIELDS.has(path);

/** The person an entry concerns, read from a `.../people/{p}` or `.../memberships/{p}` target. */
function subjectOf(target: string): string[] {
  const m = /\/(?:people|memberships)\/([A-Za-z0-9_-]{1,64})$/.exec(target);
  return m ? [m[1] as string] : [];
}

/** JSON-safe copy (Dates become ISO strings); null and undefined mean "no value". */
function plain(value: unknown): Record<string, unknown> | undefined {
  return value === null || value === undefined
    ? undefined
    : (JSON.parse(JSON.stringify(value)) as Record<string, unknown>);
}

/** Maps an identity entry to an audit entry; the time is the audit engine's server clock. */
export function toAuditEntry(e: AuditEntry): ChangeEntry {
  const subjectIds = subjectOf(e.target);
  const before = plain(e.before);
  const after = plain(e.after);
  return {
    actorId: e.actorId,
    action: e.action,
    target: e.target,
    ...(before === undefined ? {} : { before }),
    ...(after === undefined ? {} : { after }),
    ...(subjectIds.length === 0 ? {} : { subjectIds }),
    categories: [ORGANIZATION_ACTIONS.has(e.action) ? ORGANIZATION_CATEGORY : IDENTITY_CATEGORY],
  };
}

/**
 * Writes the entries and events of one change through the audit engine, in the caller's
 * transaction (R-SEC-049, R-SEC-027). Events keep the ID the identity engine gave them, so a
 * retry with the same event fails with ALREADY_EXISTS instead of overwriting it.
 */
// @rule R-SEC-049
export async function writeTrail(
  deps: HandlerDeps,
  orgId: string,
  written: { readonly audit: readonly AuditEntry[]; readonly events: readonly DomainEvent[] },
): Promise<void> {
  const writeDeps = { newId: deps.newId, now: deps.now, allowField: allowIdentityField };
  for (const entry of written.audit)
    await record(deps.auditTx, orgId, toAuditEntry(entry), writeDeps);
  for (const { id, type, payload } of written.events)
    await emit(deps.auditTx, orgId, { type, payload }, writeDeps, id);
}
