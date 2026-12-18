import type { AuditTx } from '../audit';
import type { CheckId, Finding, FixInput } from './types';

/** Transaction-scoped document access; the platform adapter implements it. Writes are buffered. */
export interface HealthTx extends AuditTx {
  set(path: string, data: object): void;
  /** One bounded page of a collection ordered by ID, optionally filtered by one field. */
  listPage<T>(
    collectionPath: string,
    options: {
      readonly where?: { readonly field: string; readonly equals: string };
      readonly afterId?: string;
      readonly limit: number;
    },
  ): Promise<readonly { readonly id: string; readonly data: T }[]>;
}

/** What one transaction attempt gets. A retry gets a NEW scope, so everything is read again. */
export interface HealthScope {
  readonly tx: HealthTx;
  readonly now: () => Date;
  readonly newId: () => string;
}

export interface HealthRuntime {
  transact<T>(fn: (scope: HealthScope) => Promise<T>): Promise<T>;
}

/** An alert to ops. It carries counts and codes only, never a person or a payload (R-HLT-008). */
export type HealthLog = (
  message: string,
  detail: Readonly<Record<string, string | number>>,
) => void;

/** One page of one check's work. */
export interface CheckPage {
  readonly checked: number;
  readonly skippedHeld: number;
  /** Items the check could not apply and listed instead of changing anything. */
  readonly needs: readonly Finding[];
  /** Items that failed on their own; the others in the page still ran (R-HLT-011). */
  readonly failed: number;
  /** Required notices not re-queued because their send-by time had passed (L15-5). */
  readonly expired?: number;
  /** Pass back as `cursor` for the next page; absent on the last page. */
  readonly next?: string;
}

export interface CheckContext {
  readonly orgId: string;
  /** The org's local date of this run, `YYYY-MM-DD`. */
  readonly runDate: string;
  /** Start of the last successful run (epoch ms); 0 on the first run. */
  readonly sinceMs: number;
  readonly cursor: string | undefined;
  readonly limit: number;
  readonly nowMs: number;
  /** False when a legal hold could not be read: a deleting check must then delete nothing. */
  readonly holdsReadable: boolean;
  /** Runs one fix in its own transaction (one transaction per item). */
  transact<T>(fn: (scope: HealthScope) => Promise<T>): Promise<T>;
  /**
   * Call inside the fix's transaction, after the engine function changed something: counts the
   * fix, raises the repeat alert, writes the person's correction record and queues the one notice
   * per person per run (R-HLT-009, R-HLT-010). A fix that changed nothing must not call it.
   */
  recordFix(scope: HealthScope, fix: FixInput): Promise<void>;
  /** Counts fixes an existing sweeper made through its own engine function (no per-target detail). */
  recordSweep(scope: HealthScope, checkId: CheckId, count: number): Promise<void>;
}

/** One check, implemented in the composition root with the other engines' public functions. */
export interface CheckPort {
  readonly id: CheckId;
  run(ctx: CheckContext): Promise<CheckPage>;
}

export interface OrgFacts {
  readonly status: string;
  readonly timeZone: string;
  readonly kind: 'trial' | 'standard';
}

export interface OrgSource {
  page(
    after: string | undefined,
  ): Promise<{ readonly ids: readonly string[]; readonly next?: string }>;
}

export interface HealthDeps {
  readonly runtime: HealthRuntime;
  readonly orgs: OrgSource;
  readonly checks: readonly CheckPort[];
  readonly log: HealthLog;
  /** True when every legal hold of the organization could be read. */
  readonly holdsReadable: (orgId: string) => Promise<boolean>;
  readonly now: () => Date;
  /** Optional: says whether an item was cleared by someone's action; default `condition_cleared`. */
  readonly resolvedHow?: (
    orgId: string,
    itemPath: string,
  ) => Promise<'by_action' | 'condition_cleared'>;
}
