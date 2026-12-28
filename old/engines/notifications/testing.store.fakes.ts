import type { NotificationsTx } from './ports';

const ODD_SLASHES = /^\/|\/$|\/\//;
const AUDIT_ONLY = /^orgs\/[^/]+\/(?:audit|domainEvents|consumerMarks)(?:\/|$)/;

/**
 * In-memory documents with the real adapter's rules (`FirestoreDocTx`): reads see committed data
 * only; writes are buffered until commit; `set` and `delete` refuse odd paths and the audit-only
 * collections; a second write of any kind to one path in a transaction throws at once; a
 * `create` of an existing document fails the commit; and a commit aborts (like Firestore
 * contention) when a document the transaction read was changed by another commit since.
 */
export class FakeStore {
  readonly docs = new Map<string, object>();
  private readonly versions = new Map<string, number>();
  /** Test hook: runs once, after the transaction body, before commit. */
  onBeforeCommit: (() => void) | null = null;
  commits = 0;

  seed(path: string, data: object): void {
    this.docs.set(path, structuredClone(data));
    this.versions.set(path, (this.versions.get(path) ?? 0) + 1);
  }

  at<T = Record<string, unknown>>(path: string): T | undefined {
    return this.docs.get(path) as T | undefined;
  }

  paths(prefix: string): string[] {
    return [...this.docs.keys()].filter((p) => p.startsWith(prefix)).sort();
  }

  /** Runs `fn` in a transaction; retries after an abort, as the SDK does (up to 5 attempts). */
  async run<T>(fn: (tx: NotificationsTx) => Promise<T>): Promise<T> {
    for (let attempt = 1; ; attempt += 1) {
      const tx = new FakeTx(this);
      try {
        const out = await fn(tx);
        const hook = this.onBeforeCommit;
        this.onBeforeCommit = null;
        hook?.();
        tx.commit();
        return out;
      } catch (e) {
        if ((e as Error).message !== 'ABORTED' || attempt >= 5) throw e;
      }
    }
  }

  version(path: string): number {
    return this.versions.get(path) ?? 0;
  }

  bump(path: string): void {
    this.versions.set(path, this.version(path) + 1);
  }
}

class FakeTx implements NotificationsTx {
  private readonly read = new Map<string, number>();
  private readonly writes: [string, 'set' | 'create' | 'delete', object?][] = [];

  constructor(private readonly store: FakeStore) {}

  get<T>(path: string): Promise<T | undefined> {
    this.read.set(path, this.store.version(path));
    const d = this.store.docs.get(path);
    return Promise.resolve(d === undefined ? undefined : (structuredClone(d) as T));
  }

  private guard(path: string, op: 'set' | 'create' | 'delete'): void {
    if (ODD_SLASHES.test(path)) throw new Error('INVALID_PATH');
    if (op !== 'create' && AUDIT_ONLY.test(path)) throw new Error('PERMISSION_DENIED');
    if (this.writes.some(([p]) => p === path)) throw new Error('DOUBLE_WRITE: ' + path);
  }

  set(path: string, data: object): void {
    this.guard(path, 'set');
    this.writes.push([path, 'set', structuredClone(data)]);
  }

  create(path: string, data: object): void {
    this.guard(path, 'create');
    this.writes.push([path, 'create', structuredClone(data)]);
  }

  delete(path: string): void {
    this.guard(path, 'delete');
    this.writes.push([path, 'delete']);
  }

  commit(): void {
    for (const [p, v] of this.read) if (this.store.version(p) !== v) throw new Error('ABORTED');
    for (const [p, op] of this.writes)
      if (op === 'create' && this.store.docs.has(p)) throw new Error('ALREADY_EXISTS');
    for (const [p, op, data] of this.writes) {
      if (op === 'delete') this.store.docs.delete(p);
      else this.store.docs.set(p, data as object);
      this.store.bump(p);
    }
    this.store.commits += 1;
  }
}
