import { emit } from '../audit';
import { outboxPathOf } from './paths';
import type { Clock, MessageRef, NotificationsTx, TxRunner } from './ports';
import type { Channel } from './templates';
import { BACKOFF_MINUTES, LEASE_MS, MAX_ATTEMPTS, OPEN_STATUSES } from './types';
import type { OutboxDoc } from './types';

const EVENT_FIELDS = new Set(['template', 'messageId']);
const allowField = (path: string): boolean => EVENT_FIELDS.has(path);

const isoAfter = (now: Date, ms: number): string => new Date(now.getTime() + ms).toISOString();

async function markFailed(tx: NotificationsTx, ref: MessageRef, doc: OutboxDoc, clock: Clock) {
  tx.set(outboxPathOf(ref.orgId, ref.id), {
    ...doc,
    status: 'failed',
    leaseUntil: null,
    updatedAt: clock.now().toISOString(),
  });
  await emit(
    tx,
    ref.orgId,
    { type: 'message.failed', payload: { template: doc.kind, messageId: ref.id } },
    { ...clock, allowField },
  );
}

/**
 * Takes the message for 60 seconds, or returns null when it is not due, not open, or still
 * leased by someone else (R-NOT-016). `sendAfter` moves to the lease end, so a crashed sender's
 * message becomes due again by itself. A message whose last attempt crashed is failed here.
 */
// @rule R-NOT-016
export function leaseOne(run: TxRunner, clock: Clock, ref: MessageRef): Promise<OutboxDoc | null> {
  return run(async (tx) => {
    const doc = await tx.get<OutboxDoc>(outboxPathOf(ref.orgId, ref.id));
    const now = clock.now();
    if (doc === undefined || !OPEN_STATUSES.includes(doc.status)) return null;
    if (Date.parse(doc.sendAfter) > now.getTime()) return null;
    if (doc.attempts >= MAX_ATTEMPTS) {
      await markFailed(tx, ref, doc, clock);
      return null;
    }
    const leaseUntil = isoAfter(now, LEASE_MS);
    const leased: OutboxDoc = {
      ...doc,
      status: 'sending',
      leaseUntil,
      sendAfter: leaseUntil,
      attempts: doc.attempts + 1,
      updatedAt: now.toISOString(),
    };
    tx.set(outboxPathOf(ref.orgId, ref.id), leased);
    return leased;
  });
}

export type Outcome =
  | {
      readonly kind: 'done';
      readonly delivered: readonly Channel[];
      readonly skipped: readonly Channel[];
    }
  | {
      readonly kind: 'wait';
      readonly delivered: readonly Channel[];
      readonly skipped: readonly Channel[];
      readonly until: Date;
    }
  | { readonly kind: 'error'; readonly delivered: readonly Channel[] };

/** An attempt failed: keep what was delivered, wait out the back-off, or fail after 5 attempts. */
async function retryOrFail(
  tx: NotificationsTx,
  ref: MessageRef,
  cur: OutboxDoc,
  delivered: readonly Channel[],
  clock: Clock,
): Promise<'failed' | 'queued'> {
  const kept = { ...cur, delivered: [...cur.delivered, ...delivered] };
  if (cur.attempts >= MAX_ATTEMPTS) {
    await markFailed(tx, ref, kept, clock);
    return 'failed';
  }
  const now = clock.now();
  const wait = (BACKOFF_MINUTES[cur.attempts - 1] as number) * 60_000;
  const next = { ...kept, leaseUntil: null, updatedAt: now.toISOString() };
  tx.set(outboxPathOf(ref.orgId, ref.id), {
    ...next,
    status: 'queued',
    sendAfter: isoAfter(now, wait),
  });
  return 'queued';
}

/**
 * Records what one attempt did, but only while the lease is still ours (a sender that took too
 * long must not overwrite the one that took over). Returns the final status, or null when the
 * lease was lost. An error retries with back-off (1, 2, 4, 8 minutes) until 5 attempts, then the
 * message is failed and `message.failed` is emitted (R-NOT-016).
 */
export function settle(
  run: TxRunner,
  clock: Clock,
  ref: MessageRef,
  leased: OutboxDoc,
  outcome: Outcome,
): Promise<'sent' | 'suppressed' | 'failed' | 'queued' | null> {
  return run(async (tx) => {
    const path = outboxPathOf(ref.orgId, ref.id);
    const cur = await tx.get<OutboxDoc>(path);
    if (cur?.status !== 'sending' || cur.leaseUntil !== leased.leaseUntil) return null;
    const now = clock.now();
    const base = { ...cur, leaseUntil: null, updatedAt: now.toISOString() };
    if (outcome.kind === 'error') return retryOrFail(tx, ref, cur, outcome.delivered, clock);
    const delivered = [...cur.delivered, ...outcome.delivered];
    const skipped = [...cur.skipped, ...outcome.skipped];
    if (outcome.kind === 'wait') {
      const next = { ...base, delivered, skipped, status: 'queued' as const };
      tx.set(path, { ...next, attempts: cur.attempts - 1, sendAfter: outcome.until.toISOString() });
      return 'queued';
    }
    const status = delivered.length > 0 ? 'sent' : 'suppressed';
    tx.set(path, { ...base, delivered, skipped, status });
    if (status === 'sent')
      await emit(
        tx,
        ref.orgId,
        { type: 'message.sent', payload: { template: cur.kind, messageId: ref.id } },
        { ...clock, allowField },
      );
    return status;
  });
}
