export declare const MAX_ROWS = 200;
/** A person row from a roster or a schedule: only these two fields are accepted. */
export interface PersonRow {
    readonly email: string;
    readonly displayName: string;
}
export interface CleanRow {
    readonly emailLower: string;
    readonly displayName: string;
}
/** Validates rows (1 to 200, known fields only) and drops repeated emails, keeping the first. */
export declare function cleanRows(rows: unknown): CleanRow[];
export declare function requireId(value: unknown, what: string): string;
export declare function cleanName(value: unknown): string;
