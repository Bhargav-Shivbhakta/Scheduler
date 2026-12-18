import type { HealthRuntime, HealthScope, HealthTx } from '@scheduler/engine-health';

type Doc = Record<string, unknown>;

/** A small strict in-memory store for the health handlers: buffered writes, create-only. */
export class HealthMemory {
  readonly docs = new Map<string, Doc>();
  nowMs = Date.parse('2027-02-02T12:00:00.000Z');
  private seq = 0;

  put(path: string, data: Doc): void {
    this.docs.set(path, structuredClone(data));
  }

  ids(col: string): string[] {
    return [...this.docs.keys()]
      .filter((k) => k.startsWith(`${col}/`) && !k.slice(col.length + 1).includes('/'))
      .map((k) => k.slice(col.length + 1))
      .sort();
  }

  readonly runtime: HealthRuntime = {
    transact: async <T>(fn: (s: HealthScope) => Promise<T>): Promise<T> => {
      const writes = new Map<string, Doc>();
      const docs = this.docs;
      const tx: HealthTx = {
        get: <D>(p: string) => Promise.resolve(structuredClone(docs.get(p)) as D | undefined),
        set: (p, d) => void writes.set(p, structuredClone(d) as Doc),
        create(p, d) {
          if (docs.has(p) || writes.has(p)) throw new Error('exists');
          writes.set(p, structuredClone(d) as Doc);
        },
        listPage: <D>(
          col: string,
          o: { where?: { field: string; equals: string }; afterId?: string; limit: number },
        ) =>
          Promise.resolve(
            this.ids(col)
              .filter((id) => o.afterId === undefined || id > o.afterId)
              .filter(
                (id) =>
                  o.where === undefined ||
                  docs.get(`${col}/${id}`)?.[o.where.field] === o.where.equals,
              )
              .slice(0, o.limit)
              .map((id) => ({ id, data: structuredClone(docs.get(`${col}/${id}`)) as D })),
          ),
      };
      const out = await fn({ tx, now: () => new Date(this.nowMs), newId: () => `n${++this.seq}` });
      for (const [p, d] of writes) docs.set(p, d);
      return out;
    },
  };
}
