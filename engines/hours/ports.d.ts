import type { AuditTx } from '../audit';
/**
 * Transaction-scoped document access (the platform adapter implements it). Reads see committed
 * data only: writes are buffered until commit, so a read never sees a write of the same
 * transaction and a second write to one path would replace the first.
 */
export interface HoursTx {
    get<T>(path: string): Promise<T | undefined>;
    set(path: string, data: object): void;
    /**
     * The person's membership document in every unit of the organization (the platform adapter's
     * `listMemberships`); `data` is the stored document, validated here.
     */
    listMemberships(orgId: string, pid: string): Promise<readonly {
        readonly unitId: string;
        readonly data: unknown;
    }[]>;
}
/** Adds the one collection listing the unit read needs. */
export interface HoursListTx extends HoursTx {
    /** At most `limit` documents of the collection. */
    list<T>(collectionPath: string, limit: number): Promise<readonly {
        readonly id: string;
        readonly data: T;
    }[]>;
}
/** What writing an audit entry and a domain event needs. */
export interface TrailDeps {
    readonly auditTx: AuditTx;
    readonly now: () => Date;
    readonly newId: () => string;
}
/** `TrailDeps` plus who is acting, for work writes that may open a week's ledger. */
export interface WorkDeps extends TrailDeps {
    readonly actorId: string;
}
export interface HoursDeps extends TrailDeps {
    readonly tx: HoursTx;
}
export interface HoursListDeps extends TrailDeps {
    readonly tx: HoursListTx;
}
