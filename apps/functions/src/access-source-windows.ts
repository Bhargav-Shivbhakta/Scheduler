import type { Firestore } from 'firebase-admin/firestore';
import type { AccessRow, AccessSource, Cursor, Page } from './access-source';

type Snap = { ref: { path: string }; data(): Record<string, unknown> };

const rowOf = (d: Snap): AccessRow => {
  const parts = d.ref.path.split('/');
  const w = (d.data()['workerAccess'] ?? {}) as Record<string, unknown>;
  const sent = w['noticeSentFor'];
  return {
    path: d.ref.path,
    unitPath: parts.slice(0, -2).join('/'),
    personId: parts[parts.length - 1] as string,
    startsAt: String(w['startsAt']),
    endsAt: String(w['endsAt']),
    kind: String(w['kind']),
    noticeSentFor: typeof sent === 'string' ? sent : null,
  };
};

export type Windows = Pick<AccessSource, 'ended' | 'endingBetween' | 'startedBetween'>;

type Query = {
  orderBy(f: string): Query;
  startAfter(...v: unknown[]): Query;
  limit(n: number): Query;
  get(): Promise<{ docs: Snap[] }>;
};

/** One page ordered by `field` then path, so rows with the same value are never skipped or repeated. */
async function page(
  q: Query,
  field: 'endsAt' | 'startsAt',
  limit: number,
  after?: Cursor,
): Promise<Page> {
  let ordered = q.orderBy(`workerAccess.${field}`).orderBy('__name__');
  if (after !== undefined) ordered = ordered.startAfter(after[0], after[1]);
  const rows = (await ordered.limit(limit).get()).docs.map(rowOf);
  const last = rows[rows.length - 1];
  const next =
    rows.length < limit || last === undefined ? null : ([last[field], last.path] as const);
  return { rows, next };
}

/** Collection-group queries over worker memberships, each bounded and served by a composite index. */
export function windows(db: Firestore): Windows {
  const open = () =>
    db
      .collectionGroup('memberships')
      .where('active', '==', true)
      .where('roles', 'array-contains', 'worker') as unknown as Query & {
      where(
        f: string,
        op: string,
        v: unknown,
      ): Query & { where(f: string, op: string, v: unknown): Query };
    };
  return {
    ended: (now, limit, after) =>
      page(open().where('workerAccess.endsAt', '<=', now), 'endsAt', limit, after),
    endingBetween: (now, until, limit, after) =>
      page(
        open().where('workerAccess.endsAt', '>', now).where('workerAccess.endsAt', '<=', until),
        'endsAt',
        limit,
        after,
      ),
    startedBetween: (since, now, limit, after) =>
      page(
        open()
          .where('workerAccess.startsAt', '>=', since)
          .where('workerAccess.startsAt', '<=', now),
        'startsAt',
        limit,
        after,
      ),
  };
}
