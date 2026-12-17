import { emit, record } from '../audit';
import type { AuditEntry as IdentityAudit, DomainEvent as IdentityEvent } from '../identity';
import type { ImportScope } from './ports';
import { IMPORT_CATEGORY, SUBJECTS_PER_ENTRY } from './limits';

/** Fields an import audit entry or event may carry: counts, codes, paths; no personal data. */
const FIELDS: ReadonlySet<string> = new Set([
  'kind',
  'termId',
  'unitId',
  'orgId',
  'orgPath',
  'from',
  'failures',
  'personId',
  'status',
  'category',
  'rows',
  'staged',
  'offerings',
  'merged',
  'people',
  'busyOnly',
  'added',
  'changed',
  'unchanged',
  'removed',
  'skipped',
  'unmatched',
  'minutes',
  'defaultGradingMinutesPerWeek',
  'before',
  'after',
  'reason',
  'roles',
  'previousRoles',
  'termId',
  'role',
  'active',
  'name',
  'updatedAt',
  'updatedBy',
  'createdAt',
  'orgAdmin',
  'files',
  'importId',
  'dueOn',
]);
export const allowImportField = (path: string): boolean =>
  FIELDS.has(path.split('.', 1)[0] as string);

const writeDeps = (s: ImportScope) => ({
  newId: s.newId,
  now: s.now,
  allowField: allowImportField,
});

export interface Entry {
  readonly actorId: string;
  readonly action: string;
  readonly target: string;
  readonly after: Record<string, unknown>;
  readonly before?: Record<string, unknown>;
  readonly reason?: string;
  readonly subjectIds?: readonly string[];
  readonly id?: string;
  /** Retention categories of the records this entry describes; `imports` is always included. */
  readonly categories?: readonly string[];
}

/** One audit entry per 10 people (the audit engine's limit), plus one when there are none. */
export async function audit(s: ImportScope, orgId: string, e: Entry): Promise<void> {
  const people = e.subjectIds ?? [];
  const pages = Math.max(1, Math.ceil(people.length / SUBJECTS_PER_ENTRY));
  for (let p = 0; p < pages; p++) {
    const ids = people.slice(p * SUBJECTS_PER_ENTRY, (p + 1) * SUBJECTS_PER_ENTRY);
    const id = e.id === undefined ? undefined : `${e.id}-${p}`;
    await record(
      s.auditTx,
      orgId,
      {
        actorId: e.actorId,
        action: e.action,
        target: e.target,
        after: e.after,
        ...(e.before === undefined ? {} : { before: e.before }),
        ...(e.reason === undefined ? {} : { reason: e.reason }),
        ...(ids.length === 0 ? {} : { subjectIds: ids }),
        categories: [IMPORT_CATEGORY, ...(e.categories ?? [])],
      },
      writeDeps(s),
      id,
    );
  }
}

export async function event(
  s: ImportScope,
  orgId: string,
  type: string,
  payload: Record<string, unknown>,
  id?: string,
): Promise<void> {
  await emit(s.auditTx, orgId, { type, payload }, writeDeps(s), id);
}

const plain = (v: unknown): Record<string, unknown> | undefined =>
  v === null || v === undefined
    ? undefined
    : (JSON.parse(JSON.stringify(v)) as Record<string, unknown>);

/** Records what an Identity call returned (its audit entries and events) in this transaction. */
export async function identityTrail(
  s: ImportScope,
  orgId: string,
  written: { readonly audit: readonly IdentityAudit[]; readonly events: readonly IdentityEvent[] },
): Promise<void> {
  for (const a of written.audit) {
    const before = plain(a.before);
    const after = plain(a.after);
    await record(
      s.auditTx,
      orgId,
      {
        actorId: a.actorId,
        action: a.action,
        target: a.target,
        ...(before === undefined ? {} : { before }),
        ...(after === undefined ? {} : { after }),
        categories: ['identity'],
      },
      writeDeps(s),
    );
  }
  for (const e of written.events)
    await emit(s.auditTx, orgId, { type: e.type, payload: e.payload }, writeDeps(s), e.id);
}
