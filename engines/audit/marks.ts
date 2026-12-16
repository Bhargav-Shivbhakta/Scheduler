import { alreadyExists, invalidInput } from './errors';
import { consumerMarkPath, eventPath, requireId } from './paths';
import type { AuditTx, ReadDeps } from './ports';
import { serverInstant } from './entry';

/**
 * Marks a domain event as processed by one consumer, in the consumer's transaction. Events are
 * never updated (R-SEC-050); the mark is a separate create-only document
 * `orgs/{o}/consumerMarks/{consumer}/events/{eventId}`; each segment is its own
 * ID, so two different consumer and event pairs can never share a path. The event must exist. A second mark for the
 * same consumer and event throws ALREADY_EXISTS, which tells the consumer to skip the event.
 */
// @rule R-SEC-050
export async function markProcessed(
  tx: AuditTx,
  orgId: string,
  consumer: string,
  eventId: string,
  deps: Pick<ReadDeps, 'now'>,
): Promise<void> {
  const org = requireId(orgId, 'organization');
  const who = requireId(consumer, 'consumer');
  const id = requireId(eventId, 'event');
  const at = serverInstant(deps.now);
  if ((await tx.get(eventPath(org, id))) === undefined)
    throw invalidInput('That event does not exist.');
  const path = consumerMarkPath(org, who, id);
  if ((await tx.get(path)) !== undefined) throw alreadyExists('This event was already processed.');
  tx.create(path, { consumer: who, eventId: id, at });
}
