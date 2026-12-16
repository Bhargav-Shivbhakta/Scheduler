/** An ID of 1 to 64 safe characters. `__proto__` is refused so IDs can be object keys. */
export declare function isId(value: unknown): value is string;
export declare function requireId(value: unknown, what: string): string;
/** A week key that exists: `2027-W53` is refused because 2027 has 52 weeks. */
export declare function requireWeekKey(value: unknown): string;
export declare function parsePersonPath(path: unknown): {
    orgId: string;
    pid: string;
};
export declare function parseUnitPath(path: unknown): {
    orgId: string;
    unitId: string;
};
export declare function parseSlotPath(path: unknown): {
    orgId: string;
    unitId: string;
};
export declare const ledgerPathOf: (orgId: string, pid: string, weekKey: string) => string;
export declare const membershipPathOf: (orgId: string, unitId: string, pid: string) => string;
