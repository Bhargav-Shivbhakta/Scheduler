/**
 * Who received the data (T-24): an organization member acting in their role, a worker viewing
 * their own records, or platform support acting as a school official under the data agreement.
 * Release 1 records no external disclosures; the university discloses outside the platform.
 */
export declare const RECIPIENT_KINDS: readonly ["school_official", "self", "contractor"];
/** The legal basis, as a fixed code (never free text); each kind allows exactly one. */
export declare const DISCLOSURE_BASES: readonly ["legitimate_educational_interest", "own_record", "contractor_school_official"];
/** Why the data was read, as a fixed code; each maps to a written statement in the README. */
export declare const DISCLOSURE_PURPOSES: readonly ["list", "inspection", "export", "support", "review"];
export type RecipientKind = (typeof RECIPIENT_KINDS)[number];
export type DisclosureBasis = (typeof DISCLOSURE_BASES)[number];
export type DisclosurePurpose = (typeof DISCLOSURE_PURPOSES)[number];
/** The one basis each recipient kind may use (R-PRV-027). */
export declare const BASIS_FOR_KIND: Readonly<Record<RecipientKind, DisclosureBasis>>;
export declare const MAX_SUBJECTS = 1000;
export declare const MAX_CATEGORIES = 1000;
/** A structured disclosure record: what a read-audit entry says (R-PRV-025). */
export interface Disclosure {
    /** Person IDs whose records were read. */
    readonly subjectIds: readonly string[];
    /** Person ID of whoever received the data. */
    readonly recipient: string;
    readonly recipientKind: RecipientKind;
    readonly basis: DisclosureBasis;
    readonly purpose: DisclosurePurpose;
    /** Retention categories of the records read; the entry is kept at least as long as they are (R-PRV-026). */
    readonly categories: readonly string[];
    /** The approved support-access grant (R-SEC-040); required for `contractor`, refused otherwise. */
    readonly supportGrantId?: string;
}
/** Checks a list of IDs (at most `max`, at least `min`) and drops repeats, keeping the first. */
export declare function cleanIdList(raw: unknown, what: string, min: number, max: number): string[];
/** Validates a disclosure (fail closed): every field required, enums only, no other fields. */
export declare function cleanDisclosure(raw: unknown): Disclosure;
