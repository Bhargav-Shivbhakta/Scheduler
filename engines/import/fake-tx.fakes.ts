import type { AuditTx } from '../audit';
import type { MembershipDoc } from '../identity';
import type { ImportTx } from './ports';
import type { FakeDb } from './testing.fakes';

const AUDIT_ONLY = /^orgs\/[^/]+\/(?:audit|domainEvents|consumerMarks)(?:\/|$)/;
const ODD_SLASHES = /^\/|\/$|\/\//;
const clone = <T>(v: T): T => structuredClone(v);

/** One transaction: reads are recorded, writes buffered, and commit aborts on a stale read. */
export class FakeTx implements ImportTx, AuditTx {
  private readonly seen = new Map<string, number>();
  private readonly sets = new Map<string, object>();
  private readonly deletes = new Set<string>();
  private readonly creates = new Map<string, object>();
  readonly afterCommit: (() => Promise<void>)[] = [];

  constructor(private readonly db: FakeDb) {}

  private touch(path: string): void {
    if (!this.seen.has(path)) this.seen.set(path, this.db.version(path));
  }

  get<T>(path: string): Promise<T | undefined> {
    this.touch(path);
    const found = this.db.docs.get(path);
    return Promise.resolve(found === undefined ? undefined : (clone(found) as T));
  }

  private guard(path: string): void {
    if (ODD_SLASHES.test(path)) throw new Error('INVALID_PATH');
    if (this.sets.has(path) || this.deletes.has(path) || this.creates.has(path))
      throw new Error(`DOUBLE_WRITE: ${path}`);
  }

  set(path: string, data: object): void {
    if (AUDIT_ONLY.test(path)) throw new Error('PERMISSION_DENIED');
    this.guard(path);
    this.sets.set(path, clone(data));
  }

  delete(path: string): void {
    if (AUDIT_ONLY.test(path)) throw new Error('PERMISSION_DENIED');
    this.guard(path);
    this.deletes.add(path);
  }

  create(path: string, data: object): void {
    this.guard(path);
    this.creates.set(path, clone(data));
  }

  async listWhere<T>(
    collectionPath: string,
    field: string,
    equals: string,
    limit: number,
    afterId?: string,
  ): Promise<{ id: string; data: T }[]> {
    const all = await this.list<Record<string, unknown>>(collectionPath, Number.MAX_SAFE_INTEGER);
    return all
      .filter((d) => d.data[field] === equals && (afterId === undefined || d.id > afterId))
      .slice(0, limit) as never;
  }

  list<T>(collectionPath: string, limit: number): Promise<{ id: string; data: T }[]> {
    if (!Number.isSafeInteger(limit) || limit < 1) throw new Error('INVALID_LIMIT');
    const depth = collectionPath.split('/').length + 1;
    const out: { id: string; data: T }[] = [];
    for (const [path, data] of [...this.db.docs].sort(([a], [b]) => a.localeCompare(b))) {
      const parts = path.split('/');
      if (!path.startsWith(`${collectionPath}/`) || parts.length !== depth) continue;
      if (out.length >= limit) break;
      this.touch(path);
      out.push({ id: parts[parts.length - 1] as string, data: clone(data) as T });
    }
    return Promise.resolve(out);
  }

  findOne<T>(collectionPath: string, field: string, value: string) {
    const depth = collectionPath.split('/').length + 1;
    for (const [path, data] of this.db.docs) {
      const parts = path.split('/');
      const inside = path.startsWith(`${collectionPath}/`) && parts.length === depth;
      if (inside && (data as Record<string, unknown>)[field] === value)
        return Promise.resolve({ id: parts[parts.length - 1] as string, data: clone(data) as T });
    }
    return Promise.resolve(undefined);
  }

  listMemberships(orgId: string, pid: string) {
    const out: { unitId: string; data: MembershipDoc }[] = [];
    for (const [path, data] of this.db.docs) {
      const m = new RegExp(`^orgs/${orgId}/units/([^/]+)/memberships/${pid}$`).exec(path);
      const d = data as MembershipDoc;
      if (m && d.orgId === orgId && d.personId === pid)
        out.push({ unitId: m[1] as string, data: clone(d) });
    }
    return Promise.resolve(out);
  }

  /** Applies the writes; a document read earlier and changed since aborts the whole commit. */
  commit(): void {
    for (const [path, v] of this.seen) if (this.db.version(path) !== v) throw new Error('ABORTED');
    for (const path of this.creates.keys())
      if (this.db.docs.has(path)) throw new Error('ALREADY_EXISTS');
    for (const [p, d] of [...this.sets, ...this.creates]) this.db.put(p, d);
    for (const p of this.deletes) this.db.remove(p);
  }
}
