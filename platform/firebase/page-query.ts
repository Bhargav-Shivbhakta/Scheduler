import type { DocumentData, Firestore, Query } from 'firebase-admin/firestore';

export interface PageOptions {
  /** Optional equality filter on one field. */
  readonly where?: { readonly field: string; readonly equals: string };
  /** Continue after the document with this ID (ordering is by document ID). */
  readonly afterId?: string;
  /** 1 to 500: a page is always bounded. */
  readonly limit: number;
}

/** One bounded page of a collection, ordered by document ID, optionally filtered by one field. */
export function pageQuery(db: Firestore, collectionPath: string, o: PageOptions): Query {
  if (!Number.isSafeInteger(o.limit) || o.limit < 1 || o.limit > 500)
    throw new Error('INVALID_LIMIT: 1 to 500');
  let q: Query<DocumentData> = db.collection(collectionPath);
  if (o.where !== undefined) q = q.where(o.where.field, '==', o.where.equals);
  q = q.orderBy('__name__');
  if (o.afterId !== undefined) q = q.startAfter(o.afterId);
  return q.limit(o.limit);
}
