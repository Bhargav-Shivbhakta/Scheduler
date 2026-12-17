import type { Firestore, Transaction } from 'firebase-admin/firestore';
import { pageQuery } from './page-query';
import type { PageOptions } from './page-query';

/** Plain shape of one membership read (platform stays free of engine types). */
export interface MembershipRead {
  readonly unitId: string;
  readonly data: {
    readonly orgId: string;
    readonly personId: string;
    readonly roles: ('unit_admin' | 'host' | 'worker')[];
    readonly active: boolean;
    readonly createdAt: string;
    readonly updatedAt: string;
    readonly updatedBy: string;
  };
}

/** Whether `path` is `orgs/{orgId}/units/{u}/memberships/{pid}` for exactly this org and person. */
function isMembershipPath(path: string, orgId: string, pid: string): boolean {
  const p = path.split('/');
  return (
    p.length === 6 && p[1] === orgId && p[2] === 'units' && p[4] === 'memberships' && p[5] === pid
  );
}

/** Audit entries, domain events and consumer marks are written only through the audit engine. */
const AUDIT_ONLY = /^orgs\/[^/]+\/(?:audit|domainEvents|consumerMarks)(?:\/|$)/;
const ODD_SLASHES = /^\/|\/$|\/\//;
const MAX_LIST_ALL = 500;

/** Firestore Timestamps become Dates at the top level, so the engines never see SDK types. */
export function fromFirestore<T>(data: unknown): T {
  const out: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(data as Record<string, unknown>)) {
    const t = value as { toDate?: () => Date } | null;
    out[key] = typeof t?.toDate === 'function' ? t.toDate() : value;
  }
  return out as T;
}

/**
 * Transaction-scoped document access for the engines. Reads go to Firestore at once; writes are
 * buffered and applied by `flush()` after every read, because a Firestore transaction cannot
 * read after it has written.
 */
export class FirestoreDocTx {
  private readonly pending: [string, object][] = [];
  private readonly creates: [string, object][] = [];
  private readonly deletes: string[] = [];

  constructor(
    private readonly db: Firestore,
    private readonly tx: Transaction,
  ) {}

  async get<T>(path: string): Promise<T | undefined> {
    const snap = await this.tx.get(this.db.doc(path));
    return snap.exists ? fromFirestore<T>(snap.data()) : undefined;
  }

  // @rule R-SEC-049
  set(path: string, data: object): void {
    this.guardWrite(path);
    this.pending.push([path, data]);
  }

  /**
   * Buffered delete, guarded like `set` (no odd slashes, never audit-only paths). A path already
   * set or deleted in this transaction is refused, so the outcome never depends on call order.
   */
  // @rule R-SEC-049
  delete(path: string): void {
    this.guardWrite(path);
    this.deletes.push(path);
  }

  private isCreated(path: string): boolean {
    return this.creates.some(([p]) => p === path);
  }

  private guardWrite(path: string): void {
    if (ODD_SLASHES.test(path))
      throw new Error('INVALID_PATH: no leading, trailing or doubled slash');
    if (AUDIT_ONLY.test(this.db.doc(path).path))
      throw new Error('PERMISSION_DENIED: write this only through the audit engine');
    if (
      this.deletes.includes(path) ||
      this.pending.some(([p]) => p === path) ||
      this.isCreated(path)
    )
      throw new Error('DOUBLE_WRITE: ' + path);
  }

  /**
   * Buffered write of a NEW document: the commit fails if it already exists (Firestore
   * `create`), so audit entries and events can never be overwritten. A second create of the
   * same path in one transaction throws at once.
   */
  // @rule R-SEC-046
  create(path: string, data: object): void {
    if (this.isCreated(path)) throw new Error('ALREADY_EXISTS: ' + path);
    if (this.deletes.includes(path) || this.pending.some(([p]) => p === path))
      throw new Error('DOUBLE_WRITE: ' + path);
    this.creates.push([path, data]);
  }

  /**
   * Up to `limit` documents directly inside a collection, with their IDs. A read: committed data
   * only. The limit is required so a caller can never read an unbounded collection.
   */
  async list<T>(collectionPath: string, limit: number): Promise<{ id: string; data: T }[]> {
    if (ODD_SLASHES.test(collectionPath))
      throw new Error('INVALID_PATH: no leading, trailing or doubled slash');
    if (!Number.isSafeInteger(limit) || limit < 1) throw new Error('INVALID_LIMIT: 1 or more');
    const snap = await this.tx.get(this.db.collection(collectionPath).limit(limit));
    return snap.docs.map((d) => ({ id: d.id, data: fromFirestore<T>(d.data()) }));
  }

  /**
   * Every document directly inside a small collection (at most 500, such as the slots of one
   * event); a larger collection throws instead of being cut short.
   */
  async listAll<T>(collectionPath: string): Promise<{ id: string; data: T }[]> {
    const found = await this.list<T>(collectionPath, MAX_LIST_ALL + 1);
    if (found.length > MAX_LIST_ALL) throw new Error('TOO_MANY_DOCUMENTS: ' + collectionPath);
    return found;
  }

  /** One bounded, ordered page (see `pageQuery`); committed data only. */
  async listPage<T>(collectionPath: string, o: PageOptions): Promise<{ id: string; data: T }[]> {
    const snap = await this.tx.get(pageQuery(this.db, collectionPath, o));
    return snap.docs.map((d) => ({ id: d.id, data: fromFirestore<T>(d.data()) }));
  }

  async findOne<T>(collectionPath: string, field: string, value: string) {
    const query = this.db.collection(collectionPath).where(field, '==', value).limit(1);
    const found = (await this.tx.get(query)).docs[0];
    return found ? { id: found.id, data: fromFirestore<T>(found.data()) } : undefined;
  }

  /**
   * The person's membership document in every unit of the organization, found by one
   * collection-group query on `memberships` where `orgId` and `personId` match (both are written
   * on every membership by the Identity engine; composite index in `firestore.indexes.json`).
   * A document counts only when its own path agrees: `orgs/{orgId}/units/{u}/memberships/{pid}`;
   * one stored at another person's or organization's path is ignored. It never lists unit documents, so a missing or deleted unit document cannot hide a
   * membership (R-HRS-051), and it reads nobody else's memberships, so a claim transaction stays
   * small and does not conflict with unrelated membership changes.
   */
  // @rule R-HRS-051
  async listMemberships(orgId: string, pid: string): Promise<MembershipRead[]> {
    const query = this.db
      .collectionGroup('memberships')
      .where('orgId', '==', orgId)
      .where('personId', '==', pid);
    const snap = await this.tx.get(query);
    return snap.docs
      .filter((d) => isMembershipPath(d.ref.path, orgId, pid))
      .map((d) => ({
        unitId: (d.ref.parent.parent as { id: string }).id,
        data: fromFirestore<MembershipRead['data']>(d.data()),
      }));
  }

  /** Applies the buffered writes; call once, after the last read. */
  flush(): void {
    for (const [path, data] of this.pending) this.tx.set(this.db.doc(path), data);
    this.pending.length = 0;
    for (const path of this.deletes) this.tx.delete(this.db.doc(path));
    this.deletes.length = 0;
    for (const [path, data] of this.creates) this.tx.create(this.db.doc(path), data);
    this.creates.length = 0;
  }
}

/** Whether an error is Firestore giving up a transaction after contention (ABORTED, code 10). */
export function isContention(error: unknown): boolean {
  const e = error as { code?: unknown } | null;
  return e?.code === 10 || e?.code === 'aborted';
}

/**
 * Runs `fn` in a Firestore transaction and flushes its buffered writes before commit.
 * `maxAttempts` (default: the SDK's own) lets a caller that retries itself make the SDK try once.
 */
export function runInTransaction<T>(
  db: Firestore,
  fn: (tx: FirestoreDocTx) => Promise<T>,
  options: { readonly maxAttempts?: number } = {},
): Promise<T> {
  const run = async (tx: Transaction) => {
    const docTx = new FirestoreDocTx(db, tx);
    const result = await fn(docTx);
    docTx.flush();
    return result;
  };
  if (options.maxAttempts === undefined) return db.runTransaction(run);
  return db.runTransaction(run, { maxAttempts: options.maxAttempts });
}
