/**
 * Transaction-scoped access the audit engine needs. Implemented by `platform/firebase`
 * (`FirestoreDocTx`); the composition root wires it in. Writes are buffered and applied after
 * every read, as in the other engines.
 */
export interface AuditTx {
    get<T>(path: string): Promise<T | undefined>;
    /**
     * Buffered write of a NEW document. The commit fails if the document already exists, so a
     * write can never overwrite an audit entry or an event (append-only).
     */
    create(path: string, data: object): void;
}
/** One stored audit entry as `list` returns it. Times are ISO-8601 UTC strings. */
export interface AuditRecord {
    readonly id: string;
    readonly actorId: string;
    readonly action: string;
    readonly target: string;
    /** The unit the target sits in, or null for organization-level targets. */
    readonly unitId: string | null;
    readonly before?: Readonly<Record<string, unknown>>;
    readonly after?: Readonly<Record<string, unknown>>;
    readonly at: string;
    readonly reason?: string;
    /** Person IDs the entry concerns (or, for a read, whose records were read). */
    readonly subjectIds?: readonly string[];
    /** Retention categories of the records the entry describes. */
    readonly categories?: readonly string[];
}
/**
 * A page query. `from` is inclusive and `to` is exclusive. The reader returns at most `limit`
 * items, newest first, and a `nextCursor` while more remain.
 */
export interface AuditQuery {
    readonly unitId?: string;
    readonly actorId?: string;
    readonly actionPrefix?: string;
    readonly from?: string;
    readonly to?: string;
    readonly limit: number;
    readonly cursor?: string;
}
export interface AuditPage {
    readonly items: readonly AuditRecord[];
    readonly nextCursor?: string;
}
/** Read side of the audit collection, implemented by the platform adapter. */
export interface AuditReader {
    query(orgId: string, query: AuditQuery): Promise<AuditPage>;
}
/** Caller-supplied check: true only for fields that may appear in `before` or `after`. */
export type FieldAllowList = (fieldPath: string) => boolean;
/** Dependencies of `record` and `emit`. `now` is the only source of timestamps (R-SEC-047). */
export interface RecordDeps {
    readonly newId: () => string;
    readonly now: () => Date;
    /** Allow-list for `before`, `after` and event payload fields. */
    readonly allowField: FieldAllowList;
}
/** Dependencies of the functions that log a read. */
export interface ReadDeps {
    readonly newId: () => string;
    readonly now: () => Date;
}
export interface ListDeps extends ReadDeps {
    readonly tx: AuditTx;
    readonly reader: AuditReader;
}
