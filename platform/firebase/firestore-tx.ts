import type { Firestore, Transaction } from 'firebase-admin/firestore';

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

/**
 * Transaction-scoped document access for the engines. Reads go to Firestore at once; writes are
 * buffered and applied by `flush()` after every read, because a Firestore transaction cannot
 * read after it has written.
 */
export class FirestoreDocTx {
  private readonly pending: [string, object][] = [];

  constructor(
    private readonly db: Firestore,
    private readonly tx: Transaction,
  ) {}

  async get<T>(path: string): Promise<T | undefined> {
    const snap = await this.tx.get(this.db.doc(path));
    return snap.exists ? (snap.data() as T) : undefined;
  }

  set(path: string, data: object): void {
    this.pending.push([path, data]);
  }

  async findOne<T>(collectionPath: string, field: string, value: string) {
    const query = this.db.collection(collectionPath).where(field, '==', value).limit(1);
    const found = (await this.tx.get(query)).docs[0];
    return found ? { id: found.id, data: found.data() as T } : undefined;
  }

  /** Reads the person's membership document in every unit of the organization (no index needed). */
  async listMemberships(orgId: string, pid: string): Promise<MembershipRead[]> {
    const units = await this.tx.get(this.db.collection(`orgs/${orgId}/units`).select());
    if (units.empty) return [];
    const refs = units.docs.map((u) => u.ref.collection('memberships').doc(pid));
    const snaps = await this.tx.getAll(...refs);
    return snaps.flatMap((s) =>
      s.exists
        ? [{ unitId: s.ref.parent.parent?.id ?? '', data: s.data() as MembershipRead['data'] }]
        : [],
    );
  }

  /** Applies the buffered writes; call once, after the last read. */
  flush(): void {
    for (const [path, data] of this.pending) this.tx.set(this.db.doc(path), data);
    this.pending.length = 0;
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
