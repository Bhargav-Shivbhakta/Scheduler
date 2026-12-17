import type {
  HoldPort,
  Log,
  OutboxHold,
  OutboxRetentionIndex,
  MessageRef,
  QueueTx,
  TxRunner,
} from './ports';
import { outboxPathOf } from './paths';
import { NOTIFICATIONS_CATEGORY } from './types';

/** Messages are deleted this long after they last changed (Legal L10-6). */
export const OUTBOX_RETENTION_DAYS = 30;
const DAY = 86_400_000;
const PAGE = 500;
const MAX_PAGES = 40;
const FINAL = new Set(['sent', 'suppressed', 'failed', 'cancelled']);

interface Stored {
  readonly recipientId?: string;
  readonly unitId?: string;
  readonly status: string;
  readonly updatedAt: string;
}

/**
 * The outbox retention sweep (daily): deletes finished messages 30 days after their last change,
 * a page at a time. Re-reads inside the transaction, so a message touched since the listing stays,
 * and running it twice is harmless. This is what removes a former member's saved address.
 * A message under a legal hold stays; an organization whose holds cannot be read is skipped
 * whole (fail closed, Legal L10-6).
 */
// @rule R-NOT-028
export async function runOutboxCleanup(d: {
  readonly run: TxRunner;
  readonly outbox: OutboxRetentionIndex;
  readonly holds: HoldPort;
  readonly now: () => Date;
  readonly log: Log;
}): Promise<number> {
  const cutoff = new Date(d.now().getTime() - OUTBOX_RETENTION_DAYS * DAY).toISOString();
  const holds = new HoldCache(d.holds);
  let removed = 0;
  for (let page = 0; page < MAX_PAGES; page += 1) {
    const due = await d.outbox.listExpired(cutoff, PAGE);
    let progress = 0;
    for (const ref of due) progress += await dropOne(d, ref, cutoff, holds);
    removed += progress;
    if (due.length < PAGE || progress === 0) break;
  }
  return removed;
}

async function dropOne(
  d: { readonly run: TxRunner; readonly log: Log },
  ref: MessageRef,
  cutoff: string,
  holds: HoldCache,
): Promise<number> {
  try {
    const list = await holds.of(ref.orgId);
    return await d.run((tx) => dropExpired(tx, ref, cutoff, list));
  } catch {
    // An organization whose holds cannot be read is skipped, never swept: the alert is raised
    // once per organization per sweep, and names no person.
    if (holds.failed(ref.orgId)) holds.alert(d.log, ref.orgId);
    else d.log('ops alert: outbox message could not be swept', { messages: 1 });
    return 0;
  }
}

/** Reads an organization's holds once per sweep; a failed read stays failed for that sweep. */
class HoldCache {
  private readonly seen = new Map<string, Promise<readonly OutboxHold[]>>();
  private readonly broken = new Set<string>();
  private readonly alerted = new Set<string>();
  constructor(private readonly port: HoldPort) {}
  of(orgId: string): Promise<readonly OutboxHold[]> {
    const known = this.seen.get(orgId);
    if (known !== undefined) return known;
    const read = this.port.holdsOf(orgId).catch((e: unknown) => {
      this.broken.add(orgId);
      throw e;
    });
    this.seen.set(orgId, read);
    return read;
  }
  failed(orgId: string): boolean {
    return this.broken.has(orgId);
  }
  /** One ops alert per organization whose holds could not be read; it names no person. */
  alert(log: Log, orgId: string): void {
    if (this.alerted.has(orgId)) return;
    this.alerted.add(orgId);
    log('ops alert: outbox cleanup skipped, legal holds could not be read', { orgs: 1 });
  }
}

function isHeld(doc: Stored, holds: readonly OutboxHold[]): boolean {
  return holds.some(
    (h) =>
      (h.category === undefined || h.category === NOTIFICATIONS_CATEGORY) &&
      (h.subjectId === undefined || h.subjectId === doc.recipientId) &&
      (h.unitId === undefined || h.unitId === doc.unitId),
  );
}

async function dropExpired(
  tx: QueueTx,
  ref: MessageRef,
  cutoff: string,
  holds: readonly OutboxHold[],
): Promise<number> {
  const path = outboxPathOf(ref.orgId, ref.id);
  const doc = await tx.get<Stored>(path);
  if (doc === undefined || !FINAL.has(doc.status) || doc.updatedAt > cutoff) return 0;
  if (isHeld(doc, holds)) return 0;
  tx.delete(path);
  return 1;
}
