export { describeEngine } from './engine-info';
export type { EngineInfo } from './engine-info';
export { AuditError, isAuditError } from './errors';
export type { AuditErrorCode } from './errors';
export type { AuditEntry, DomainEvent } from './entry';
export { emit, record } from './record';
export { recordRead, withAuditedRead } from './read';
export type { ReadCtx } from './read';
export { list, DEFAULT_PAGE_SIZE, MAX_PAGE_SIZE } from './list';
export type { AuditFilter } from './list';
export { planPurge } from './retention';
export type { PurgeCandidate, RetentionPolicy } from './retention';
export { DENIED_KEYS } from './sanitize';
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
  WriteDeps,
} from './ports';
