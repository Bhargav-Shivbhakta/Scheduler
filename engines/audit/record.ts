import { cleanEntry, cleanEvent, serverInstant } from './entry';
import type { AuditEntry, DomainEvent } from './entry';
import { alreadyExists, invalidInput } from './errors';
import { requireSmall } from './sanitize';
import { auditPath, eventPath, requireId } from './paths';
import type { AuditTx, RecordDeps } from './ports';

function requireAllowList(deps: RecordDeps) {
  if (typeof deps.allowField !== 'function') throw invalidInput('A field allow-list is required.');
  return deps.allowField;
}

/**
 * Picks the document ID: the caller's deterministic ID (retries are then harmless, R-CODE-023;
 * a repeat is refused) or one from the injected `newId`.
 */
// @rule R-SEC-046
async function createOnce(
  tx: AuditTx,
  path: (id: string) => string,
  deps: Pick<RecordDeps, 'newId'>,
  data: object,
  givenId: string | undefined,
): Promise<string> {
  requireSmall(data);
  if (typeof deps.newId !== 'function') throw invalidInput('An ID generator is required.');
  const id = requireId(givenId ?? deps.newId(), 'ID');
  if (givenId !== undefined && (await tx.get(path(id))) !== undefined)
    throw alreadyExists('This record was already written.');
  tx.create(path(id), data);
  return id;
}

/**
 * Writes one audit entry to `orgs/{o}/audit/{id}` inside the caller's transaction. The entry
 * is create-only: it can never replace an existing entry. `before` and `after` must pass the
 * caller's allow-list and the built-in deny-list. Returns the entry's ID.
 */
// @rule R-SEC-046
// @rule R-SEC-047
export async function record(
  tx: AuditTx,
  orgId: string,
  entry: AuditEntry,
  deps: RecordDeps,
  id?: string,
): Promise<string> {
  const org = requireId(orgId, 'organization');
  const allow = requireAllowList(deps);
  const data = cleanEntry(org, entry, allow, serverInstant(deps.now));
  return createOnce(tx, (i) => auditPath(org, i), deps, data, id);
}

/**
 * Writes one domain event to `orgs/{o}/domainEvents/{id}` inside the caller's transaction,
 * create-only. Pass a deterministic `id` when a retry must not write the event twice.
 */
// @rule R-SEC-046
// @rule R-SEC-047
export async function emit(
  tx: AuditTx,
  orgId: string,
  event: DomainEvent,
  deps: RecordDeps,
  id?: string,
): Promise<string> {
  const org = requireId(orgId, 'organization');
  const data = cleanEvent(event, requireAllowList(deps), serverInstant(deps.now));
  return createOnce(tx, (i) => eventPath(org, i), deps, data, id);
}
