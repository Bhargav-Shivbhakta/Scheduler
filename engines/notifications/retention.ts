import type { Log, OutboxRetentionIndex, MessageRef, QueueTx, TxRunner } from './ports';
import { outboxPathOf } from './paths';

/** Messages are deleted this long after they last changed (Legal L10-6). */
export const OUTBOX_RETENTION_DAYS = 30;
const DAY = 86_400_000;
const PAGE = 500;
const MAX_PAGES = 40;
const FINAL = new Set(['sent', 'suppressed', 'failed', 'cancelled']);

interface Stored {
  readonly status: string;
  readonly updatedAt: string;
}

/**
 * The outbox retention sweep (daily): deletes finished messages 30 days after their last change,
 * a page at a time. Re-reads inside the transaction, so a message touched since the listing stays,
 * and running it twice is harmless. This is what removes a former member's saved address.
 */
// @rule R-NOT-028
export async function runOutboxCleanup(d: {
  readonly run: TxRunner;
  readonly outbox: OutboxRetentionIndex;
  readonly now: () => Date;
  readonly log: Log;
}): Promise<number> {
  const cutoff = new Date(d.now().getTime() - OUTBOX_RETENTION_DAYS * DAY).toISOString();
  let removed = 0;
  for (let page = 0; page < MAX_PAGES; page += 1) {
    const due = await d.outbox.listExpired(cutoff, PAGE);
    let progress = 0;
    for (const ref of due) progress += await dropOne(d, ref, cutoff);
    removed += progress;
    if (due.length < PAGE || progress === 0) break;
  }
  return removed;
}

async function dropOne(
  d: { readonly run: TxRunner; readonly log: Log },
  ref: MessageRef,
  cutoff: string,
): Promise<number> {
  try {
    return await d.run((tx) => dropExpired(tx, ref, cutoff));
  } catch {
    d.log('ops alert: outbox message could not be swept', { messages: 1 });
    return 0;
  }
}

async function dropExpired(tx: QueueTx, ref: MessageRef, cutoff: string): Promise<number> {
  const path = outboxPathOf(ref.orgId, ref.id);
  const doc = await tx.get<Stored>(path);
  if (doc === undefined || !FINAL.has(doc.status) || doc.updatedAt > cutoff) return 0;
  tx.delete(path);
  return 1;
}
