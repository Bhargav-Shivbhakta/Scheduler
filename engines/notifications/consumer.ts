import { isAuditError, markProcessed } from '../audit';
import { HANDLERS as CORE, type ConsumerDeps } from './handlers';
import { ATTENDANCE_HANDLERS } from './handlers-attendance';

/** Every event that causes a message. */
export const HANDLERS = { ...CORE, ...ATTENDANCE_HANDLERS };
import { requireId } from './paths';
import type { NotificationsTx, QueueTx } from './ports';

export type { ConsumerDeps } from './handlers';
export const CONSUMER = 'notifications';

/** Holds a handler's writes until it succeeds, so a half-done handler never leaves messages behind. */
function bufferedTx(tx: QueueTx): QueueTx & { apply(): void } {
  const ops: (() => void)[] = [];
  return {
    get: (path) => tx.get(path),
    set: (path, data) => void ops.push(() => tx.set(path, data)),
    delete: (path) => void ops.push(() => tx.delete(path)),
    apply: () => ops.forEach((op) => op()),
  };
}

/** Parked for operations: the type and a reason code only, never the payload (R-NOT-029). */
function deadLetter(
  tx: NotificationsTx,
  org: string,
  id: string,
  type: unknown,
  e: unknown,
  now: Date,
) {
  const reason = String((e as { code: string }).code);
  tx.create(`orgs/${org}/deadLetters/${id}`, { type, reason, at: now.toISOString() });
}

export type Consumed = 'applied' | 'ignored' | 'duplicate' | 'malformed';

/**
 * Turns one domain event into messages, in one transaction with its consumer mark, so a retry or
 * a second delivery does nothing twice (R-NOT-015). Events that cause no message are ignored and
 * not marked. A malformed payload is marked and logged, never retried.
 */
// @rule R-NOT-029
export async function consumeDomainEvent(
  d: ConsumerDeps,
  orgId: string,
  id: string,
): Promise<Consumed> {
  const org = requireId(orgId, 'organization');
  const eventId = requireId(id, 'event');
  const found = await d.run(async (tx) => {
    const doc = await tx.get<{ type?: unknown; payload?: unknown }>(
      `orgs/${org}/domainEvents/${eventId}`,
    );
    const handler = typeof doc?.type === 'string' ? HANDLERS[doc.type] : undefined;
    if (doc === undefined || handler === undefined) return 'ignored' as const;
    try {
      await markProcessed(tx, org, CONSUMER, eventId, d);
    } catch (e) {
      if (isAuditError(e) && e.code === 'ALREADY_EXISTS') return 'duplicate' as const;
      throw e;
    }
    const p = (
      typeof doc.payload === 'object' && doc.payload !== null ? doc.payload : {}
    ) as Record<string, unknown>;
    const buffer = bufferedTx(tx);
    try {
      await handler({ d, tx: buffer, orgId: org, eventId, p });
      buffer.apply();
      return 'applied' as const;
    } catch (e) {
      if ((e as { name?: unknown }).name !== 'NotificationsError') throw e;
      deadLetter(tx, org, eventId, doc.type, e, d.now());
      return 'malformed' as const;
    }
  });
  if (found === 'malformed')
    d.log('ops alert: required notice could not be built, dead-lettered', {
      type: 'notifications.malformed',
    });
  return found;
}
