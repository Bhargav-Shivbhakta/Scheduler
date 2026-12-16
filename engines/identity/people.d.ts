import type { IdentityDeps } from './ports';
import type { CleanRow } from './validate';
import type { AuditEntry, Ctx, DomainEvent, PersonDoc, UnitRole } from './types';
export interface GrantSummary {
    readonly added: number;
    readonly changed: number;
    readonly unchanged: number;
}
export declare function makeEvent(deps: IdentityDeps, type: DomainEvent['type'], payload: Record<string, unknown>): DomainEvent;
export declare function newPerson(deps: IdentityDeps, row: CleanRow, actor: string): PersonDoc;
export declare function requireActiveUnit(deps: IdentityDeps, orgId: string, unitId: string): Promise<void>;
/** Adds `role` to the person's membership in the unit; returns true when anything changed. */
export declare function ensureRole(deps: IdentityDeps, path: string, who: {
    orgId: string;
    pid: string;
}, role: UnitRole, actor: string): Promise<boolean>;
/**
 * Grants `role` to every row's person in the unit. Idempotent on `emailLower`: a second run
 * with the same rows changes and emits nothing.
 */
export declare function grantRole(ctx: Ctx, path: {
    orgId: string;
    unitId: string;
}, rows: readonly CleanRow[], role: UnitRole, deps: IdentityDeps): Promise<{
    summary: GrantSummary;
    events: DomainEvent[];
}>;
export declare function grantAudit(deps: IdentityDeps, ctx: Ctx, action: string, target: string, summary: GrantSummary): AuditEntry[];
