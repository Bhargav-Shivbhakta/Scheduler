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
  /** At most `limit` documents of a collection whose `field` equals `equals`; the filter runs in the store, before the limit. */
  listWhere<T>(
    collectionPath: string,
    field: string,
    equals: string,
    limit: number,
    afterId?: string,
  ): Promise<{ id: string; data: T }[]>;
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
  /** Size and content type as stored, or undefined when there is no such object. */
  stat(
    ref: string,
  ): Promise<
    | { readonly size: number; readonly contentType: string; readonly temporaryHold: boolean }
    | undefined
  >;
  /**
   * Sets or clears the object's temporary hold. Storage lifecycle rules and `remove` never delete
   * an object under a temporary hold. A missing object is an error.
   */
  setHold(ref: string, on: boolean): Promise<void>;
  /** One page of every object in the import bucket, oldest name first. */
  list(
    pageToken: string | null,
    limit: number,
  ): Promise<{
    readonly objects: readonly {
      readonly ref: string;
      readonly createdAt: string;
      readonly temporaryHold: boolean;
    }[];
    readonly next: string | null;
  }>;
  read(ref: string): Promise<Uint8Array>;
  /** A V4 signed PUT URL for exactly this object: size and content type are fixed by the URL. */
  signUpload(
    ref: string,
    limits: {
      readonly maxBytes: number;
      readonly contentType: string;
      readonly expiresInSeconds: number;
    },
  ): Promise<string>;
  /** Deletes the object. An object under a temporary hold is NOT deleted: this throws. */
  remove(ref: string): Promise<void>;
}

/** Membership writes, all through the Identity engine (T-46). `closeWorker` removes only the worker role, for one term. */
export interface IdentityPort {
  upsertRoster(
    ctx: Ctx,
    unitPath: string,
    rows: unknown,
    termId: unknown,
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

/** A legal hold: `category` and `subjectId` are both optional (T-23); a unit hold names the unit as subject. */
export interface ImportHold {
  readonly category?: string;
  readonly subjectId?: string;
}

export interface ImportDeps {
  readonly runtime: ImportRuntime;
  readonly files: FileStore;
  /**
   * The organization's legal holds, read in full (a failure or too many holds throws). Deletion
   * of staged data and raw files waits while a hold on `imports` applies (T-23, T-54).
   */
  readonly holds: (orgId: string, unitId: string) => Promise<readonly ImportHold[]>;
  readonly identity: IdentityPort;
  /** Ops alert (logged as an error and watched); optional so engine tests need no logger. */
  readonly alert?: (message: string, detail: Record<string, string>) => void;
}
