export declare function isId(value: unknown): value is string;
export declare function requireId(value: unknown, what: string): string;
/** An ISO-8601 UTC instant with milliseconds, e.g. `2026-01-05T10:00:00.000Z`, and a real date. */
export declare function requireInstant(value: unknown, what: string): string;
/**
 * Checks that `target` is a full path inside organization `orgId` (`orgs/{o}` or deeper, no empty, `.` or `..` segments) and returns the unit it sits in, or null.
 */
export declare function unitOfTarget(orgId: string, target: unknown): string | null;
export declare const auditPath: (orgId: string, id: string) => string;
export declare const eventPath: (orgId: string, id: string) => string;
/** A full path to one stored record: `orgs/{o}/...` with at least one more segment. */
export declare function requireFullPath(value: unknown, what: string): string;
export declare const consumerMarkPath: (orgId: string, consumer: string, eventId: string) => string;
