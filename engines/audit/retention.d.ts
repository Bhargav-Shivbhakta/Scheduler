/** The retention category of the audit log itself (and of disclosure entries). */
export declare const AUDIT_CATEGORY = "audit";
export declare const MAX_RETENTION_DAYS = 36500;
export declare const MAX_CANDIDATES = 100000;
/**
 * An organization's retention schedule: whole days to keep each category of record. There is
 * no default (R-PRV-010): a category with no entry, or a policy with no schedule, is kept.
 */
export interface RetentionPolicy {
    readonly retentionDays?: Readonly<Record<string, number>>;
}
/**
 * A stored record the retention job might delete. `createdAt` is an ISO-8601 UTC string.
 * `categories` are the retention categories of the records it DESCRIBES, copied from the
 * `categories` an audit or disclosure entry declares when it is written (T-23); `subjectIds`
 * are the people it concerns. An entry stored at `orgs/{o}/audit/{id}` (whatever its category) that declares no `categories`
 * is always kept (R-PRV-028).
 */
export interface PurgeCandidate {
    /** Full path of the stored record, e.g. `orgs/o1/audit/a1`. */
    readonly path: string;
    readonly category: string;
    readonly createdAt: string;
    readonly categories?: readonly string[];
    readonly subjectIds?: readonly string[];
}
/**
 * A legal hold. It holds every record of its `category` (the record's own or one it describes),
 * of its `subjectId` (plus every audit entry that names no subjects), or, when both are given, only records matching both. A hold with neither
 * is refused.
 */
export interface LegalHold {
    readonly holdId: string;
    readonly category?: string;
    readonly subjectId?: string;
}
/**
 * Pure. Returns the full paths of records strictly older than their keep period at `now`.
 * - The keep period is the longest period among the record's own category and the categories it
 *   describes (R-PRV-026); if any of them has no schedule the record is kept (R-PRV-010).
 * - A record under a legal hold is never selected (R-PRV-026).
 * - An audit entry that declares no categories is never selected (R-PRV-028).
 * - No record younger than (or exactly as old as) its period is selected (R-PRV-018).
 * Invalid input, including two candidates with the same path, throws, so a bad call can never
 * purge anything. Deleting is a later task.
 */
export declare function planPurge(orgPolicy: RetentionPolicy, now: Date, candidates: readonly PurgeCandidate[], holds: readonly LegalHold[]): string[];
