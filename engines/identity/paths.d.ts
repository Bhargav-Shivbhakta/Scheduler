export interface UnitRef {
    readonly orgId: string;
    readonly unitId: string;
}
export declare function isId(value: unknown): value is string;
/** Parses `orgs/{o}`; anything else is INVALID_INPUT. */
export declare function parseOrgPath(path: unknown): string;
/** Parses `orgs/{o}/units/{u}` (optionally followed by a deeper path without `..`). */
export declare function parseUnitPath(path: unknown): UnitRef;
export declare const orgPath: (orgId: string) => string;
export declare const unitPath: (orgId: string, unitId: string) => string;
export declare const personPath: (orgId: string, pid: string) => string;
export declare const membershipPath: (orgId: string, unitId: string, pid: string) => string;
export declare const emailIndexPath: (orgId: string, emailLower: string) => string;
