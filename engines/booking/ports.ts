import type { AuditTx } from '../audit';
import type { CalendarTx } from '../calendar';

/**
 * Transaction-scoped document access (the platform adapter implements it). Reads see committed
 * data only: writes are buffered until commit, so a read never sees a write of the same
 * transaction. `listMemberships` is the collection-group lookup the Hours engine needs (T-32).
 */
export interface BookingTx extends CalendarTx {
  listMemberships(
    orgId: string,
    pid: string,
  ): Promise<readonly { readonly unitId: string; readonly data: unknown }[]>;
}

/** What one transaction attempt gets. A retry gets a NEW scope, so everything is read again. */
export interface TxScope {
  readonly tx: BookingTx;
  readonly auditTx: AuditTx;
  readonly now: () => Date;
  readonly newId: () => string;
}

/**
 * How Booking runs transactions. The composition root (`apps/functions`) implements it with the
 * Firestore adapter; `transact` runs `fn` once in a fresh transaction (no hidden retries, so the
 * 5-retry rule of R-CLM-018 is Booking's own) and `isContention` recognises the platform's
 * "another transaction changed these documents" error.
 */
export interface BookingRuntime {
  transact<T>(fn: (scope: TxScope) => Promise<T>): Promise<T>;
  isContention(error: unknown): boolean;
  sleep(ms: number): Promise<void>;
  /** A number in [0, 1), for the jitter. */
  random(): number;
}
