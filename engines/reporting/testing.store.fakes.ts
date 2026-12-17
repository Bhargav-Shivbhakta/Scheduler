import type { BookingTx } from '../booking';
import type { AuditTx } from '../audit';
import type { HoursListTx } from '../hours';

const ODD_SLASHES = /^\/|\/$|\/\//;
const AUDIT_ONLY = /^orgs\/[^/]+\/(?:audit|domainEvents|consumerMarks)(?:\/|$)/;

export type Tx = BookingTx & AuditTx & HoursListTx;

interface Buffers {
  reads: Map<string, number>;
  writes: Map<string, object | null>;
  creates: Map<string, object>;
}

interface PageOptions {
  where?: { field: string; equals: string };
  afterId?: string;
  limit: number;
}

/**
 * In-memory documents that behave like the platform adapter, and a little stricter: reads see
 * committed data only (never the transaction's own writes), writes are buffered until commit, a
 * path may be written once per transaction, odd paths and the audit-only collections refuse
 * `set`, `create` of an existing document fails the commit, and a list needs a limit of 1 to 500.
 */
export class FakeStore {
  readonly docs = new Map<string, object>();
  private readonly versions = new Map<string, number>();
  reads = 0;
  failCreate: ((path: string) => boolean) | null = null;

  seed(path: string, data: object): void {
    this.docs.set(path, structuredClone(data));
    this.versions.set(path, (this.versions.get(path) ?? 0) + 1);
  }

  /** A membership as Identity writes it (T-32): `orgId` and `personId` come from the path. */
  seedMember(path: string, data: object): void {
    const m = /^orgs\/([^/]+)\/units\/[^/]+\/memberships\/([^/]+)$/.exec(path);
    this.seed(path, { orgId: m?.[1], personId: m?.[2], ...data });
  }

  private memberships(orgId: string, pid: string) {
    return [...this.docs.entries()].filter(([p, d]) => {
      const parts = p.split('/');
      const m = d as { orgId?: unknown; personId?: unknown };
      return (
        parts.length === 6 &&
        parts[1] === orgId &&
        parts[4] === 'memberships' &&
        parts[5] === pid &&
        m.orgId === orgId &&
        m.personId === pid
      );
    });
  }

  at<T = Record<string, unknown>>(path: string): T | undefined {
    return this.docs.get(path) as T | undefined;
  }

  paths(prefix: string): string[] {
    return [...this.docs.keys()].filter((p) => p.startsWith(prefix)).sort();
  }

  private children(col: string): string[] {
    return [...this.docs.keys()]
      .filter((p) => p.startsWith(`${col}/`) && !p.slice(col.length + 1).includes('/'))
      .sort();
  }

  private rows<T>(col: string, paths: string[]) {
    return paths.map((p) => ({
      id: p.slice(col.length + 1),
      data: structuredClone(this.docs.get(p)) as T,
    }));
  }

  reader() {
    return {
      get: <T>(path: string) =>
        Promise.resolve(structuredClone(this.docs.get(path)) as T | undefined),
    };
  }

  begin(): { tx: Tx; commit: () => void } {
    const buf: Buffers = { reads: new Map(), writes: new Map(), creates: new Map() };
    return { tx: this.txOver(buf), commit: () => this.commitBuffers(buf) };
  }

  private track(buf: Buffers, p: string): void {
    this.reads += 1;
    buf.reads.set(p, this.versions.get(p) ?? 0);
  }

  private pageOf<T>(col: string, o: PageOptions, max: number, read: (p: string) => void) {
    if (!Number.isSafeInteger(o.limit) || o.limit < 1 || o.limit > max)
      throw new Error('INVALID_LIMIT: 1 to 500');
    const ids = this.children(col)
      .filter((p) => o.afterId === undefined || p.slice(col.length + 1) > o.afterId)
      .filter(
        (p) =>
          o.where === undefined ||
          (this.docs.get(p) as Record<string, unknown>)[o.where.field] === o.where.equals,
      )
      .slice(0, o.limit);
    ids.forEach(read);
    return Promise.resolve(this.rows<T>(col, ids));
  }

  private txOver(buf: Buffers): Tx {
    const read = (p: string) => this.track(buf, p);
    const put = (path: string, value: object | null) => {
      if (ODD_SLASHES.test(path)) throw new Error('INVALID_PATH');
      if (AUDIT_ONLY.test(path)) throw new Error('PERMISSION_DENIED');
      if (buf.writes.has(path) || buf.creates.has(path)) throw new Error('DOUBLE_WRITE: ' + path);
      buf.writes.set(path, value);
    };
    const page = <T>(col: string, o: PageOptions, max = 500) => this.pageOf<T>(col, o, max, read);
    return {
      get: <T>(path: string) => {
        read(path);
        const d = this.docs.get(path);
        return Promise.resolve(d === undefined ? undefined : (structuredClone(d) as T));
      },
      set: (path: string, data: object) => put(path, structuredClone(data)),
      delete: (path: string) => put(path, null),
      create: (path: string, data: object) => {
        if (buf.creates.has(path) || buf.writes.has(path)) throw new Error('DOUBLE_WRITE: ' + path);
        buf.creates.set(path, structuredClone(data));
      },
      list: <T>(col: string, limit = 500) => page<T>(col, { limit }, 501),
      listPage: <T>(col: string, o: PageOptions) => page<T>(col, o),
      listMemberships: (orgId: string, pid: string) => {
        const found = this.memberships(orgId, pid);
        found.forEach(([p]) => read(p));
        return Promise.resolve(
          found.map(([p, d]) => ({ unitId: p.split('/')[3] as string, data: structuredClone(d) })),
        );
      },
    } as unknown as Tx;
  }

  private commitBuffers(buf: Buffers): void {
    for (const [p, v] of buf.reads)
      if ((this.versions.get(p) ?? 0) !== v) throw new Error('ABORTED');
    if ([...buf.creates.keys()].some((p) => this.docs.has(p) || this.failCreate?.(p) === true))
      throw new Error('ALREADY_EXISTS');
    for (const [p, d] of [...buf.writes, ...buf.creates]) {
      if (d === null) this.docs.delete(p);
      else this.docs.set(p, d);
      this.versions.set(p, (this.versions.get(p) ?? 0) + 1);
    }
  }
}
