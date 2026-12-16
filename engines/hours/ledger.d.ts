import { type LedgerDoc, type LedgerEntry } from './types';
/**
 * Validates a ledger document (stored or about to be written) and returns a clean copy. Nothing
 * is defaulted: a wrong shape, a duplicate slot, an entry outside the organization or a
 * `workMinutes` that is not the sum of the entries throws LEDGER_INVALID (R-HRS-016).
 */
export declare function parseLedger(raw: unknown, orgId: string): LedgerDoc;
export declare const findEntry: (doc: LedgerDoc, slotPath: string) => LedgerEntry | undefined;
export declare function withEntry(doc: LedgerDoc, entry: LedgerEntry): LedgerDoc;
export declare const withoutEntry: (doc: LedgerDoc, slotPath: string) => LedgerDoc;
export declare const withEntryMinutes: (doc: LedgerDoc, slotPath: string, minutes: number) => LedgerDoc;
export declare function withAllocation(doc: LedgerDoc, unitId: string, minutes: number): LedgerDoc;
/** Notes that a unit admin set this unit's allocation at `at` (epoch ms); see R-HRS-049. */
export declare const withAdminSet: (doc: LedgerDoc, unitId: string, at: number) => LedgerDoc;
export declare const withOverSoftLimit: (doc: LedgerDoc) => LedgerDoc;
/**
 * Carries a released approval's reduction over to the approvals that remain: those made after it
 * (`later`) have their prior value raised by `by`, and `owed` (the part of the reduction that
 * could not be restored) is added to the reduction of the approval on `owedTo`.
 */
export declare const withCarry: (doc: LedgerDoc, c: {
    later: readonly string[];
    by: number;
    owedTo: string | undefined;
    owed: number;
}) => LedgerDoc;
