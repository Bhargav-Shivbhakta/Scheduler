export { describeEngine } from './engine-info';
export type { EngineInfo } from './engine-info';
export { AuditError, isAuditError } from './errors';
export type { AuditErrorCode } from './errors';
export type { AuditEntry, ChangeEntry, DomainEvent, ReadEntry } from './entry';
export { EVENT_OPTIONAL_FIELDS, EVENT_PAYLOAD_FIELDS, matchesCatalog } from './event-catalog';
export type { CatalogEventType } from './event-catalog';
export { emit, record } from './record';
export { markProcessed } from './marks';
export { recordRead, withAuditedRead } from './read';
export type { ReadCtx } from './read';
export { list, unwrapList, DEFAULT_PAGE_SIZE, MAX_PAGE_SIZE } from './list';
export type { AuditFilter, ListResult } from './list';
export {
  BASIS_FOR_KIND,
  DISCLOSURE_BASES,
  DISCLOSURE_PURPOSES,
  RECIPIENT_KINDS,
} from './disclosure';
export type { Disclosure, DisclosureBasis, DisclosurePurpose, RecipientKind } from './disclosure';
export { AUDIT_CATEGORY, cleanHold, planPurge } from './retention';
export { CONFIRMATION_CATEGORY, confirmationCandidate } from './confirmation';
export type { LegalHold, PurgeCandidate, RetentionPolicy } from './retention';
export { DENIED_STEMS } from './sanitize';
export type {
  AuditPage,
  AuditQuery,
  AuditReader,
  AuditRecord,
  AuditTx,
  FieldAllowList,
  ListDeps,
  ReadDeps,
  RecordDeps,
} from './ports';
