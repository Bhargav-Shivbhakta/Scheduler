import type { AuditTx } from '../audit';
import type { CalendarTx } from './ports';

/** In-memory documents with Firestore-like transactions: reads see committed data only. */
export class FakeStore {
  readonly docs = new Map<string, object>();
  private writes: (() => void)[] = [];
  private creates: [string, object][] = [];

  seed(path: string, data: object): void {
    this.docs.set(path, structuredClone(data));
  }

  at<T = Record<string, unknown>>(path: string): T | undefined {
    return this.docs.get(path) as T | undefined;
  }

  paths(prefix: string): string[] {
    return [...this.docs.keys()].filter((p) => p.startsWith(prefix));
  }

  readonly tx: CalendarTx & AuditTx = {
    get: <T>(path: string) => {
      const d = this.docs.get(path);
      return Promise.resolve(d === undefined ? undefined : (structuredClone(d) as T));
    },
    set: (path, data) => {
      const copy = structuredClone(data);
      this.writes.push(() => void this.docs.set(path, copy));
    },
    delete: (path) => {
      this.writes.push(() => void this.docs.delete(path));
    },
    list: <T>(col: string) =>
      Promise.resolve(
        [...this.docs.entries()]
          .filter(([p]) => p.startsWith(`${col}/`) && !p.slice(col.length + 1).includes('/'))
          .map(([p, d]) => ({ id: p.slice(col.length + 1), data: structuredClone(d) as T })),
      ),
    create: (path, data) => {
      this.creates.push([path, structuredClone(data)]);
    },
  };

  /** Applies the buffered writes; like the store, a create of an existing document fails. */
  commit(): void {
    if (this.creates.some(([p]) => this.docs.has(p))) {
      this.rollback();
      throw new Error('ALREADY_EXISTS');
    }
    for (const w of this.writes) w();
    for (const [p, d] of this.creates) this.docs.set(p, d);
    this.rollback();
  }

  rollback(): void {
    this.writes = [];
    this.creates = [];
  }
}
