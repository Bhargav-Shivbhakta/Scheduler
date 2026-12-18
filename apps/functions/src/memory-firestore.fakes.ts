import type { Firestore } from 'firebase-admin/firestore';

type Row = { path: string; data: Record<string, unknown> };
type Filter = (r: Row) => boolean;

const idOf = (path: string): string => path.split('/').at(-1) as string;
const parentOf = (path: string): string => path.split('/').slice(0, -1).join('/');
/** A field by name; `a.b` reaches into a nested map, as Firestore queries do. */
const field = (r: Row, f: string): unknown =>
  f === '__name__'
    ? idOf(r.path)
    : f
        .split('.')
        .reduce<unknown>((v, k) => (v as Record<string, unknown> | undefined)?.[k], r.data);

const OPS: Record<string, (a: unknown, b: unknown) => boolean> = {
  '==': (a, b) => a === b,
  '<=': (a, b) => a !== undefined && (a as string | number) <= (b as string | number),
  '>=': (a, b) => a !== undefined && (a as string | number) >= (b as string | number),
  '>': (a, b) => a !== undefined && (a as string | number) > (b as string | number),
  'array-contains': (a, b) => Array.isArray(a) && a.includes(b),
};

function snapOf(rows: Row[]) {
  return {
    docs: rows.map((r) => ({
      id: idOf(r.path),
      data: () => structuredClone(r.data),
      exists: true,
      ref: { path: r.path, parent: { parent: { id: idOf(parentOf(parentOf(r.path))) } } },
    })),
  };
}

interface Q {
  readonly rows: Row[];
  readonly orders: string[];
  readonly after?: unknown[];
  readonly max?: number;
  readonly desc: boolean;
}

/** The sort key of a row: `__name__` sorts by full path, so a collection-group cursor can tie-break. */
const keyOf = (r: Row, f: string): string => String(f === '__name__' ? r.path : field(r, f));
/** A cursor value for `__name__` may be a bare ID (collection queries) or a full path. */
const cursorKey = (r: Row, f: string, v: unknown): string =>
  f === '__name__' && !String(v).includes('/') ? idOf(r.path) : keyOf(r, f);

/** Is `r` after the cursor values, comparing the ordering keys one after another? */
function isAfter(r: Row, q: Q): boolean {
  const vals = q.after as unknown[];
  for (let i = 0; i < vals.length; i++) {
    const f = q.orders[i] as string;
    const c = cursorKey(r, f, vals[i]).localeCompare(String(vals[i]));
    if (c !== 0) return q.desc ? c < 0 : c > 0;
  }
  return false;
}

/** A query over rows: the filters, orderings, a cursor and a limit that the code uses. */
function query(q: Q): unknown {
  return {
    where: (f: string, op: string, v: unknown) =>
      query({
        ...q,
        rows: q.rows.filter((r) =>
          (OPS[op] as (a: unknown, b: unknown) => boolean)(field(r, f), v),
        ),
      }),
    orderBy: (f: string, dir?: string) =>
      query({ ...q, orders: [...q.orders, f], desc: dir === 'desc' }),
    startAfter: (...v: unknown[]) => query({ ...q, after: v }),
    limit: (n: number) => query({ ...q, max: n }),
    get: () => {
      let list = [...q.rows];
      const sign = q.desc ? -1 : 1;
      list.sort((a, b) => {
        for (const f of q.orders) {
          const c = keyOf(a, f).localeCompare(keyOf(b, f));
          if (c !== 0) return sign * c;
        }
        return 0;
      });
      if (q.after !== undefined) list = list.filter((r) => isAfter(r, q));
      return Promise.resolve(snapOf(q.max === undefined ? list : list.slice(0, q.max)));
    },
  };
}

const start = (rows: Row[]): unknown => query({ rows, orders: [], desc: false });

/** An in-memory stand-in for the Firestore Admin calls the notification adapters make. */
export class MemoryFirestore {
  constructor(readonly docs: Map<string, object> = new Map()) {}

  seed(path: string, data: object): void {
    this.docs.set(path, structuredClone(data));
  }

  private rows(filter: Filter): Row[] {
    return [...this.docs]
      .map(([path, data]) => ({ path, data: data as Record<string, unknown> }))
      .filter(filter);
  }

  asFirestore(): Firestore {
    return {
      doc: (path: string) => ({
        get: () => {
          const data = this.docs.get(path);
          return Promise.resolve({ exists: data !== undefined, data: () => structuredClone(data) });
        },
      }),
      collection: (col: string) => start(this.rows((r) => parentOf(r.path) === col)),
      collectionGroup: (name: string) => start(this.rows((r) => idOf(parentOf(r.path)) === name)),
    } as unknown as Firestore;
  }
}
