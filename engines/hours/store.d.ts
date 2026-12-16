import type { HoursTx } from './ports';
import { type LedgerDoc } from './types';
/**
 * Reads one week's ledger. A missing document is an EMPTY week (`EMPTY_LEDGER`, version 0): a
 * person who has no work and no allocation that week has no document. A stored document that is
 * not valid throws LEDGER_INVALID. A path this transaction already wrote is refused, because the
 * platform buffers writes and the read would show stale data.
 */
export declare function readLedger(tx: HoursTx, orgId: string, pid: string, weekKey: string): Promise<LedgerDoc>;
/**
 * The only function that writes a ledger; it stores `version + 1`. The document is validated first (so the work minutes
 * can never differ from the sum of the entries), and each path may be written once per
 * transaction: a second write would silently replace the first.
 */
export declare function writeLedger(tx: HoursTx, orgId: string, pid: string, weekKey: string, doc: LedgerDoc): void;
