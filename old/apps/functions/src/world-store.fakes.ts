import type { AuditTx } from '@scheduler/engine-audit';
import type { BookingTx } from '@scheduler/engine-booking';

const ODD_SLASHES = /^\/|\/$|\/\//;
const AUDIT_ONLY = /^orgs\/[^/]+\/(?:audit|domainEvents|consumerMarks)(?:\/|$)/;

/** The platform's "another transaction changed these documents" error (Firestore ABORTED). */
export class ContentionError extends Error {
  constructor() {
    super('ABORTED: contention');
  }
}

type Tx = BookingTx & AuditTx;

/**
 * In-memory documents that behave like the real adapter, and a little stricter: reads see
 * committed data only, writes are buffered until commit, `set` and `delete` refuse odd paths and
 * the audit-only collections, a path may be written once per transaction, `create` of an existing
 * document fails the commit, and a transaction whose reads changed under it is aborted with
 * `ContentionError` (optimistic stand-in for Firestore's locking).
 */
export class FakeStore {
  readonly docs = new Map<string, object>();
  private readonly versions = new Map<string, number>();
  readonly commits: string[][] = [];

  seed(path: string, data: object): void {
    this.docs.set(path, structuredClone(data));
    this.bump(path);
  }

  /** A membership as the Identity engine writes it (T-32): `orgId` and `personId` from the path. */
  seedMember(path: string, data: object): void {
    const m = /^orgs\/([^/]+)\/units\/[^/]+\/memberships\/([^/]+)$/.exec(path);
    this.seed(path, { orgId: m?.[1], personId: m?.[2], ...data });
  }

  at<T = Record<string, unknown>>(path: string): T | undefined {
    return this.docs.get(path) as T | undefined;
  }

  paths(prefix: string): string[] {
    return [...this.docs.keys()].filter((p) => p.startsWith(prefix)).sort();
  }

  private bump(path: string): void {
    this.versions.set(path, (this.versions.get(path) ?? 0) + 1);
  }

  private children(col: string): string[] {
    return [...this.docs.keys()]
      .filter((p) => p.startsWith(`${col}/`) && !p.slice(col.length + 1).includes('/'))
      .sort();
  }

  private memberships(orgId: string, pid: string) {
    return [...this.docs.entries()].filter(([p, d]) => {
      const m = d as { orgId?: unknown; personId?: unknown };
      const parts = p.split('/');
      const here = parts.length === 6 && parts[1] === orgId && parts[4] === 'memberships';
      return here && parts[5] === pid && m.orgId === orgId && m.personId === pid;
    });
  }

  /** A read-only snapshot of committed documents (no read set, nothing to conflict with). */
  reader(now: () => Date) {
    return {
      now,
      get: <T>(path: string) =>
        Promise.resolve(structuredClone(this.docs.get(path)) as T | undefined),
      listAll: <T>(col: string) =>
        Promise.resolve(
          this.children(col).map((p) => ({
            id: p.slice(col.length + 1),
            data: structuredClone(this.docs.get(p)) as T,
          })),
        ),
      listMemberships: (orgId: string, pid: string) =>
        Promise.resolve(
          this.memberships(orgId, pid).map(([p, d]) => ({
            unitId: unitOf(p),
            data: structuredClone(d),
          })),
        ),
    };
  }

  /** A fresh transaction: a NEW object each time, with its own read set and write buffer. */
  begin(): { tx: Tx; commit: () => void } {
    const buf: Buffers = {
      reads: new Map(),
      listed: new Map(),
      writes: new Map(),
      creates: new Map(),
    };
    return { tx: this.txOver(buf), commit: () => this.commitBuffers(buf) };
  }

  private rowsOf<T>(col: string, paths: string[]) {
    return paths.map((p) => ({
      id: p.slice(col.length + 1),
      data: structuredClone(this.docs.get(p)) as T,
    }));
  }

  /** The document paths of one page: ordered by ID, filtered by one field, after an ID, bounded. */
  private page(col: string, o: PageOptions): string[] {
    if (!Number.isSafeInteger(o.limit) || o.limit < 1 || o.limit > 500)
      throw new Error('INVALID_LIMIT: 1 to 500');
    const field = o.where?.field ?? '';
    return this.children(col)
      .filter((p) => o.afterId === undefined || p.slice(col.length + 1) > o.afterId)
      .filter((p) => o.where === undefined || this.docField(p, field) === o.where.equals)
      .slice(0, o.limit);
  }

  private docField(path: string, field: string): unknown {
    return (this.docs.get(path) as Record<string, unknown>)[field];
  }

  private txOver(buf: Buffers): Tx {
    const read = (path: string) => void buf.reads.set(path, this.versions.get(path) ?? 0);
    const put = (path: string, value: object | null) => bufferWrite(buf, path, value);
    return {
      get: <T>(path: string) => {
        read(path);
        const d = this.docs.get(path);
        return Promise.resolve(d === undefined ? undefined : (structuredClone(d) as T));
      },
      set: (path, data) => put(path, data),
      delete: (path) => put(path, null),
      create: (path, data) => {
        if (buf.creates.has(path)) throw new Error('ALREADY_EXISTS: ' + path);
        if (buf.writes.has(path)) throw new Error('DOUBLE_WRITE: ' + path);
        buf.creates.set(path, structuredClone(data));
      },
      list: <T>(col: string) => {
        const ids = this.children(col);
        buf.listed.set(col, ids.join('|'));
        ids.forEach(read);
        return Promise.resolve(this.rowsOf<T>(col, ids));
      },
      listPage: <T>(col: string, o: PageOptions) => {
        const ids = this.page(col, o);
        ids.forEach(read);
        return Promise.resolve(this.rowsOf<T>(col, ids));
      },
      listMemberships: (orgId, pid) => {
        const found = this.memberships(orgId, pid);
        found.forEach(([p]) => read(p));
        return Promise.resolve(
          found.map(([p, d]) => ({ unitId: unitOf(p), data: structuredClone(d) })),
        );
      },
    };
  }

  private commitBuffers(buf: Buffers): void {
    const stale = [...buf.reads].some(([p, v]) => (this.versions.get(p) ?? 0) !== v);
    const grew = [...buf.listed].some(([col, ids]) => this.children(col).join('|') !== ids);
    if (stale || grew) throw new ContentionError();
    if ([...buf.creates.keys()].some((p) => this.docs.has(p))) throw new Error('ALREADY_EXISTS');
    for (const [p, d] of [...buf.writes, ...buf.creates]) {
      if (d === null) this.docs.delete(p);
      else this.docs.set(p, d);
      this.bump(p);
    }
    // The per-person claim counter is bookkeeping, not part of what a claim writes.
    const keys = [...buf.writes.keys(), ...buf.creates.keys()].filter(
      (p) => !p.includes('/claimRate/'),
    );
    if (keys.length > 0) this.commits.push(keys);
  }
}

function bufferWrite(buf: Buffers, path: string, value: object | null): void {
  if (ODD_SLASHES.test(path))
    throw new Error('INVALID_PATH: no leading, trailing or doubled slash');
  if (AUDIT_ONLY.test(path))
    throw new Error('PERMISSION_DENIED: write this only through the audit engine');
  if (buf.writes.has(path) || buf.creates.has(path)) throw new Error('DOUBLE_WRITE: ' + path);
  buf.writes.set(path, value === null ? null : structuredClone(value));
}

interface PageOptions {
  where?: { field: string; equals: string };
  afterId?: string;
  limit: number;
}

const unitOf = (path: string): string => path.split('/')[3] as string;

interface Buffers {
  reads: Map<string, number>;
  listed: Map<string, string>;
  writes: Map<string, object | null>;
  creates: Map<string, object>;
}
