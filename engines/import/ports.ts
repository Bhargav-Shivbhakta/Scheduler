import type { AuditTx } from '../audit';
import type {
  Ctx,
  GradingChange,
  GrantSummary,
  IdentityDeps,
  MembershipDoc,
  RoleCloseResult,
  Written,
} from '../identity';

/**
 * Transaction-scoped documents. Reads see committed data only; writes are buffered (the
 * platform's `FirestoreDocTx`). Memberships are read here and written only through Identity.
 */
export interface ImportTx {
  get<T>(path: string): Promise<T | undefined>;
  set(path: string, data: object): void;
  delete(path: string): void;
  /** At most `limit` documents directly inside a collection. */
  list<T>(collectionPath: string, limit: number): Promise<{ id: string; data: T }[]>;
  listMemberships(
    orgId: string,
    pid: string,
  ): Promise<readonly { readonly unitId: string; readonly data: MembershipDoc }[]>;
}

/** What one transaction attempt gets; a retry gets a new scope. */
export interface ImportScope {
  readonly tx: ImportTx;
  readonly auditTx: AuditTx;
  /** Identity's deps over the SAME transaction (`identity.tx` reads and writes the same buffer). */
  readonly identity: IdentityDeps;
  readonly now: () => Date;
  readonly newId: () => string;
}

export interface ImportRuntime {
  transact<T>(fn: (scope: ImportScope) => Promise<T>): Promise<T>;
}

/** Private file storage under the organization's prefix. No client can read it. */
export interface FileStore {
  read(ref: string): Promise<Uint8Array>;
  remove(ref: string): Promise<void>;
}

/** Faculty ID to university email. Matching runs in memory; the IDs are never stored. */
export interface FacultyDirectory {
  emailsFor(orgId: string, ids: readonly string[]): Promise<ReadonlyMap<string, string>>;
  /**
   * Loads the pairs from a `hosts` file. Memory only: an implementation must never write an ID to
   * a database, a log or a file, and forgets them after a short time.
   */
  register(orgId: string, pairs: readonly { facultyId: string; email: string }[]): Promise<void>;
}

/** Membership writes, all through the Identity engine (T-46). `closeWorker` removes only the worker role, for one term. */
export interface IdentityPort {
  upsertRoster(
    ctx: Ctx,
    unitPath: string,
    rows: unknown,
    deps: IdentityDeps,
  ): Promise<Written<GrantSummary>>;
  deriveHosts(
    ctx: Ctx,
    unitPath: string,
    rows: unknown,
    deps: IdentityDeps,
  ): Promise<Written<GrantSummary>>;
  closeWorker(
    ctx: Ctx,
    unitPath: string,
    personId: string,
    termId: string,
    deps: IdentityDeps,
  ): Promise<Written<RoleCloseResult>>;
  setGradingDefault(
    ctx: Ctx,
    unitPath: string,
    personId: string,
    minutes: number,
    deps: IdentityDeps,
  ): Promise<Written<GradingChange>>;
}

export interface ImportDeps {
  readonly runtime: ImportRuntime;
  readonly files: FileStore;
  readonly directory: FacultyDirectory;
  readonly identity: IdentityPort;
}
