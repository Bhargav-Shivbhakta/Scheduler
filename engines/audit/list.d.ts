import type { Ctx } from '../identity';
import type { AuditError } from './errors';
import type { AuditPage, ListDeps } from './ports';
export declare const DEFAULT_PAGE_SIZE = 50;
export declare const MAX_PAGE_SIZE = 100;
/** What an admin may filter the audit log by. `from` is inclusive, `to` is exclusive. */
export interface AuditFilter {
    readonly unitId?: string;
    readonly actorId?: string;
    /** Matches actions that start with this text, e.g. `slot.` or `slot.claimed`. */
    readonly actionPrefix?: string;
    readonly from?: string;
    readonly to?: string;
    /** 1 to 100; 50 when omitted. */
    readonly pageSize?: number;
    /** The `nextCursor` of the previous page. */
    readonly cursor?: string;
}
/**
 * The outcome of `list`. A refused call is a RESULT, not a throw, so the transaction that holds
 * the denial entry commits; the caller then throws `error` (use `unwrapList` after the commit).
 */
export type ListResult = {
    readonly ok: true;
    readonly page: AuditPage;
} | {
    readonly ok: false;
    readonly error: AuditError;
};
/**
 * Lists audit entries, newest first, one page at a time. Only the unit admin of the filtered
 * unit or the organization admin may call it (a unit admin must name the unit).
 *
 * A successful call logs the disclosure (subjects of the returned entries) in `deps.tx`; if that
 * fails, no entries come back. A refused call buffers a `list.denied` entry in `deps.tx` and
 * RETURNS `{ ok: false, error }` instead of throwing, so the transaction commits and the denial
 * entry persists; the caller commits first and then throws the error (`unwrapList`).
 * Malformed input still throws INVALID_INPUT and logs nothing.
 */
export declare function list(rawCtx: Ctx, filter: AuditFilter, deps: ListDeps): Promise<ListResult>;
/** Call AFTER the transaction has committed: returns the page, or throws the denial. */
export declare function unwrapList(result: ListResult): AuditPage;
