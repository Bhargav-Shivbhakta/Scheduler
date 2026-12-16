import { type Disclosure } from './disclosure';
import type { AuditTx, ReadDeps } from './ports';
/** The part of the caller's context a read log needs (the identity engine's `Ctx` fits). */
export interface ReadCtx {
    readonly orgId: string;
    readonly pid: string;
}
/** Writes the read entry; a disclosure may name no subjects here (`list` of an empty page). */
export declare function writeRead(tx: AuditTx, ctx: ReadCtx, target: string, disclosure: Disclosure, deps: ReadDeps): Promise<string>;
/**
 * Logs a read of a protected record as a structured disclosure record: the person IDs whose
 * records were read, the recipient and its kind, the basis, the purpose and the retention
 * categories, all from fixed enums or IDs (no free text). At least one subject is required.
 * Returns the entry's ID.
 */
export declare function recordRead(tx: AuditTx, ctx: ReadCtx, target: string, disclosure: Disclosure, deps: ReadDeps): Promise<string>;
/**
 * Runs `read` and logs it in the same transaction. The caller, target, clock and (when fixed)
 * disclosure are validated BEFORE `read` runs, so a bad call never reads. A disclosure computed
 * from the result (to name the subjects actually returned) can only be validated after it. The result is returned only after the log
 * entry is written (fail closed): if logging throws, the caller gets the error, never the data.
 * When the read itself throws, nothing is logged because nothing was read. The entry is create-
 * only, so the transaction as a whole fails if the store refuses it at commit. The caller must
 * hand the data on only after the transaction commits (see the README).
 */
export declare function withAuditedRead<T>(tx: AuditTx, ctx: ReadCtx, target: string, disclosure: Disclosure | ((result: T) => Disclosure), read: () => Promise<T>, deps: ReadDeps): Promise<T>;
