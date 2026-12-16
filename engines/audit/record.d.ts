import type { AuditEntry, DomainEvent } from './entry';
import type { AuditTx, RecordDeps } from './ports';
/**
 * Writes one audit entry to `orgs/{o}/audit/{id}` inside the caller's transaction. The entry
 * is create-only: it can never replace an existing entry. `before` and `after` must pass the
 * caller's allow-list and the built-in deny-list. Returns the entry's ID.
 */
export declare function record(tx: AuditTx, orgId: string, entry: AuditEntry, deps: RecordDeps, id?: string): Promise<string>;
/**
 * Writes one domain event to `orgs/{o}/domainEvents/{id}` inside the caller's transaction,
 * create-only. Pass a deterministic `id` when a retry must not write the event twice.
 */
export declare function emit(tx: AuditTx, orgId: string, event: DomainEvent, deps: RecordDeps, id?: string): Promise<string>;
