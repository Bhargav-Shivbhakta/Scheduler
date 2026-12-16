import { FieldPath, type Firestore, type Transaction } from 'firebase-admin/firestore';

/** Plain shape of one membership read (platform stays free of engine types). */
export interface MembershipRead {
  readonly unitId: string;
  readonly data: {
    readonly roles: ('unit_admin' | 'host' | 'worker')[];
    readonly active: boolean;
    readonly createdAt: string;
    readonly updatedAt: string;
    readonly updatedBy: string;
  };
}

/** Audit entries, domain events and consumer marks are written only through the audit engine. */
const AUDIT_ONLY = /^orgs\/[^/]+\/(?:audit|domainEvents|consumerMarks)(?:\/|$)/;
const ODD_SLASHES = /^\/|\/$|\/\//;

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
    if (ODD_SLASHES.test(path))
      throw new Error('INVALID_PATH: no leading, trailing or doubled slash');
    if (AUDIT_ONLY.test(this.db.doc(path).path))
      throw new Error('PERMISSION_DENIED: write this only through the audit engine');
    this.pending.push([path, data]);
  }

  /**
   * Buffered write of a NEW document: the commit fails if it already exists (Firestore
   * `create`), so audit entries and events can never be overwritten. A second create of the
   * same path in one transaction throws at once.
   */
  // @rule R-SEC-046
  create(path: string, data: object): void {
    if (this.creates.some(([p]) => p === path)) throw new Error('ALREADY_EXISTS: ' + path);
    this.creates.push([path, data]);
  }

  /**
   * Up to `limit` documents directly inside a collection, with their IDs. A read, so it sees
   * committed data only; buffered writes stay buffered until `flush`. The limit is required so a
   * caller can never read an unbounded collection.
   */
  async list<T>(collectionPath: string, limit: number): Promise<{ id: string; data: T }[]> {
    if (ODD_SLASHES.test(collectionPath))
      throw new Error('INVALID_PATH: no leading, trailing or doubled slash');
    if (!Number.isSafeInteger(limit) || limit < 1) throw new Error('INVALID_LIMIT: 1 or more');
    const snap = await this.tx.get(this.db.collection(collectionPath).limit(limit));
    return snap.docs.map((d) => ({ id: d.id, data: fromFirestore<T>(d.data()) }));
  }

  async findOne<T>(collectionPath: string, field: string, value: string) {
    const query = this.db.collection(collectionPath).where(field, '==', value).limit(1);
    const found = (await this.tx.get(query)).docs[0];
    return found ? { id: found.id, data: fromFirestore<T>(found.data()) } : undefined;
  }

  /**
   * The person's membership document in every unit of the organization, found by one
   * collection-group query on `memberships` bounded to this organization's paths, never by
   * listing unit documents: a unit document that is missing or deleted cannot hide a membership
   * (R-HRS-051). Document IDs here are 1 to 64 characters of `A-Za-z0-9_-`, so the bounds
   * below hold every membership of the organization; the person is then picked by ID.
   */
  // @rule R-HRS-051
  async listMemberships(orgId: string, pid: string): Promise<MembershipRead[]> {
    const base = `orgs/${orgId}/units`;
    const low = `${base}/-/memberships/-`;
    const high = `${base}/${'z'.repeat(64)}/memberships/${'z'.repeat(64)}`;
    const query = this.db
      .collectionGroup('memberships')
      .where(FieldPath.documentId(), '>=', low)
      .where(FieldPath.documentId(), '<=', high);
    const snap = await this.tx.get(query);
    return snap.docs
      .filter((d) => d.id === pid && d.ref.path.startsWith(`${base}/`))
      .map((d) => ({
        unitId: (d.ref.parent.parent as { id: string }).id,
        data: fromFirestore<MembershipRead['data']>(d.data()),
      }));
  }

  /** Applies the buffered writes; call once, after the last read. */
  flush(): void {
    for (const [path, data] of this.pending) this.tx.set(this.db.doc(path), data);
    this.pending.length = 0;
    for (const [path, data] of this.creates) this.tx.create(this.db.doc(path), data);
    this.creates.length = 0;
  }
}

/** Runs `fn` in a Firestore transaction and flushes its buffered writes before commit. */
export function runInTransaction<T>(
  db: Firestore,
  fn: (tx: FirestoreDocTx) => Promise<T>,
): Promise<T> {
  return db.runTransaction(async (tx) => {
    const docTx = new FirestoreDocTx(db, tx);
    const result = await fn(docTx);
    docTx.flush();
    return result;
  });
}
