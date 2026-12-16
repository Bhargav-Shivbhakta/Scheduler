import type { FieldAllowList } from './ports';
import { type Disclosure } from './disclosure';
export declare const MAX_REASON = 500;
export declare const MAX_ENTRY_SUBJECTS = 10;
export declare const MAX_ENTRY_CATEGORIES = 10;
/**
 * What `record` writes. There is no `at`: the time is always the server clock (R-SEC-047), and an
 * input that carries one is refused. Actions are dotted, e.g. `slot.claimed`. The action `read`
 * is reserved for disclosure records and needs `disclosure`; no other action may carry it.
 */
export interface ChangeEntry {
    readonly actorId: string;
    readonly action: string;
    /** Full path of the changed record, inside the actor's organization (or the organization itself). */
    readonly target: string;
    readonly before?: Readonly<Record<string, unknown>>;
    readonly after?: Readonly<Record<string, unknown>>;
    readonly reason?: string;
    /** Person IDs the change concerns (at most 10), so disclosures can be found by person. */
    readonly subjectIds?: readonly string[];
    /**
     * Retention categories of the records this entry describes (1 to 10). Required on every change
     * entry (R-PRV-028); a retention job keeps any entry that declares none (R-PRV-026).
     */
    readonly categories: readonly string[];
}
/** A read-audit entry: only a disclosure (its subjects and categories live inside it). */
export interface ReadEntry {
    readonly actorId: string;
    readonly action: 'read';
    readonly target: string;
    readonly disclosure: Disclosure;
}
export type AuditEntry = ChangeEntry | ReadEntry;
/** What `emit` writes to `orgs/{o}/domainEvents/{id}`; the time is the server clock. */
export interface DomainEvent {
    /** Dotted name, e.g. `slot.claimed`. */
    readonly type: string;
    readonly payload: Readonly<Record<string, unknown>>;
}
/** The server clock as an ISO-8601 UTC string; an invalid clock throws. */
export declare function serverInstant(now: unknown): string;
export declare function requireDotted(value: unknown, what: string): string;
/** Validates an entry (fail closed) and returns the document to store; `at` is the server time. */
export declare function cleanEntry(orgId: string, raw: unknown, allow: FieldAllowList, at: string): Record<string, unknown>;
/** Validates an event (fail closed): payload keys pass the allow-list and the deny-list. */
export declare function cleanEvent(raw: unknown, allow: FieldAllowList, at: string): Record<string, unknown>;
