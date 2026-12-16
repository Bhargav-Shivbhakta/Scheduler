import type { AuditTx, ReadDeps } from './ports';
/**
 * Marks a domain event as processed by one consumer, in the consumer's transaction. Events are
 * never updated (R-SEC-050); the mark is a separate create-only document
 * `orgs/{o}/consumerMarks/{consumer}/events/{eventId}`; each segment is its own
 * ID, so two different consumer and event pairs can never share a path. The event must exist. A second mark for the
 * same consumer and event throws ALREADY_EXISTS, which tells the consumer to skip the event.
 */
export declare function markProcessed(tx: AuditTx, orgId: string, consumer: string, eventId: string, deps: Pick<ReadDeps, 'now'>): Promise<void>;
