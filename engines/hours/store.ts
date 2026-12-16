import { HoursError } from './errors';
import { parseLedger } from './ledger';
import { ledgerPathOf } from './paths';
import type { HoursTx } from './ports';
import { EMPTY_LEDGER, type LedgerDoc } from './types';

/** Ledger paths each transaction has written, so it can neither read nor rewrite them. */
const written = new WeakMap<object, Set<string>>();

/**
 * Reads one week's ledger. A missing document is an EMPTY week (`EMPTY_LEDGER`, version 0): a
 * person who has no work and no allocation that week has no document. A stored document that is
 * not valid throws LEDGER_INVALID. A path this transaction already wrote is refused, because the
 * platform buffers writes and the read would show stale data.
 */
export async function readLedger(
  tx: HoursTx,
  orgId: string,
  pid: string,
  weekKey: string,
): Promise<LedgerDoc> {
  const path = ledgerPathOf(orgId, pid, weekKey);
  if (written.get(tx)?.has(path))
    throw new HoursError(
      'SAME_TRANSACTION',
      'This ledger was already written in this transaction.',
    );
  const raw = await tx.get<unknown>(path);
  return raw === undefined ? EMPTY_LEDGER : parseLedger(raw, orgId);
}

/**
 * The only function that writes a ledger; it stores `version + 1`. The document is validated first (so the work minutes
 * can never differ from the sum of the entries), and each path may be written once per
 * transaction: a second write would silently replace the first.
 */
export function writeLedger(
  tx: HoursTx,
  orgId: string,
  pid: string,
  weekKey: string,
  doc: LedgerDoc,
): void {
  const path = ledgerPathOf(orgId, pid, weekKey);
  const clean = parseLedger(structuredClone({ ...doc, version: doc.version + 1 }), orgId);
  const seen = written.get(tx) ?? new Set<string>();
  if (seen.has(path))
    throw new HoursError(
      'SAME_TRANSACTION',
      'This ledger was already written in this transaction.',
    );
  seen.add(path);
  written.set(tx, seen);
  tx.set(path, clean);
}
