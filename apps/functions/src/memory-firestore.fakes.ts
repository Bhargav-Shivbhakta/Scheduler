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

/** A query over rows: the few filters, one ordering, a cursor and a limit that the code uses. */
function query(rows: Row[], order?: string, after?: unknown, max?: number, desc = false): unknown {
  const q = {
    where: (f: string, op: string, v: unknown) =>
      query(
        rows.filter((r) => (OPS[op] as (a: unknown, b: unknown) => boolean)(field(r, f), v)),
        order,
        after,
        max,
        desc,
      ),
    orderBy: (f: string, dir?: string) => query(rows, f, after, max, dir === 'desc'),
    startAfter: (v: unknown) => query(rows, order, v, max, desc),
    limit: (n: number) => query(rows, order, after, n, desc),
    get: () => {
      let list = [...rows];
      if (order !== undefined)
        list.sort(
          (a, b) =>
            (desc ? -1 : 1) * String(field(a, order)).localeCompare(String(field(b, order))),
        );
      if (after !== undefined)
        list = list.filter((r) => String(field(r, order ?? '__name__')) > String(after));
      return Promise.resolve(snapOf(max === undefined ? list : list.slice(0, max)));
    },
  };
  return q;
}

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
      collection: (col: string) => query(this.rows((r) => parentOf(r.path) === col)),
      collectionGroup: (name: string) => query(this.rows((r) => idOf(parentOf(r.path)) === name)),
    } as unknown as Firestore;
  }
}
