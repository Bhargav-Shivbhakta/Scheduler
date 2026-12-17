import { invalidInput, recordInvalid } from './errors';
import { cleanMessage, messageId, type MessageInput } from './message';
import { requireId, outboxPathOf } from './paths';
import type { Clock, QueueTx } from './ports';
import { isTemplateKind, TEMPLATES } from './templates';
import { NOTIFICATIONS_CATEGORY } from './types';
import type { OutboxDoc } from './types';

const MAX_CANCEL = 100;

/**
 * Queues one message in the caller's transaction, so it commits or fails with the change that
 * caused it (R-NOT-015). The ID is `{eventId}_{kind}_{recipientId}`: queuing the same message
 * again changes nothing, so a retry never sends twice. A different message that maps to an
 * existing ID is refused. Returns whether a new message was written.
 */
// @rule R-NOT-015
export async function enqueue(
  tx: QueueTx,
  orgId: string,
  message: MessageInput,
  clock: Clock,
): Promise<'queued' | 'exists'> {
  const org = requireId(orgId, 'organization');
  const m = cleanMessage(message);
  const path = outboxPathOf(org, messageId(m));
  const found = await tx.get<OutboxDoc>(path);
  if (found !== undefined) {
    if (found.eventId !== m.eventId || found.kind !== m.kind || found.recipientId !== m.recipientId)
      throw recordInvalid('That message ID is already used by another message.');
    return 'exists';
  }
  const at = clock.now().toISOString();
  const doc: OutboxDoc = {
    eventId: m.eventId,
    kind: m.kind,
    recipientId: m.recipientId,
    unitId: m.unitId,
    data: m.data,
    startsAt: m.startsAt,
    channels: TEMPLATES[m.kind].channels,
    delivered: [],
    skipped: [],
    status: 'queued',
    sendAfter: m.sendAfter ?? at,
    emailSnapshot: m.emailSnapshot,
    gate: m.gate,
    category: NOTIFICATIONS_CATEGORY,
    leaseUntil: null,
    attempts: 0,
    createdAt: at,
    updatedAt: at,
  };
  tx.set(path, doc);
  return 'queued';
}

export interface CancelMatch {
  readonly eventId: string;
  readonly kinds: readonly string[];
  readonly recipientIds: readonly string[];
}

/**
 * Cancels queued messages by their deterministic IDs (R-DRP-009): only a message still
 * `queued` changes; one being sent or already sent is left alone. Returns the number cancelled.
 */
export async function cancelQueued(
  tx: QueueTx,
  orgId: string,
  match: CancelMatch,
  clock: Clock,
): Promise<number> {
  const org = requireId(orgId, 'organization');
  const eventId = requireId(match.eventId, 'event');
  const kinds = [...match.kinds];
  const people = match.recipientIds.map((r) => requireId(r, 'recipient'));
  if (!kinds.every(isTemplateKind)) throw invalidInput('That message kind is not on the list.');
  if (kinds.length === 0 || people.length === 0 || kinds.length * people.length > MAX_CANCEL)
    throw invalidInput('Name 1 to 100 messages to cancel.');
  let cancelled = 0;
  for (const kind of kinds) {
    for (const recipientId of people) {
      const path = outboxPathOf(org, messageId({ eventId, kind, recipientId }));
      const doc = await tx.get<OutboxDoc>(path);
      if (doc === undefined || doc.status !== 'queued') continue;
      tx.set(path, { ...doc, status: 'cancelled', updatedAt: clock.now().toISOString() });
      cancelled += 1;
    }
  }
  return cancelled;
}
