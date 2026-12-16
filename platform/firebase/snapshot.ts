import type { Firestore } from 'firebase-admin/firestore';
import { FirestoreDocTx } from './firestore-tx';

/** What a snapshot read can do: read documents, never write (the type has no write methods). */
export interface SnapshotReader {
  get<T>(path: string): Promise<T | undefined>;
  listAll<T>(collectionPath: string): Promise<{ id: string; data: T }[]>;
  now(): Date;
}

/**
 * Runs `fn` as a read-only Firestore transaction: a consistent snapshot that takes no locks and
 * never conflicts with writers, so listing candidates cannot disturb a claim in progress.
 */
export function runSnapshot<T>(db: Firestore, fn: (r: SnapshotReader) => Promise<T>): Promise<T> {
  return db.runTransaction(
    async (tx) => {
      const reader = new FirestoreDocTx(db, tx);
      return fn({
        get: (p) => reader.get(p),
        listAll: (c) => reader.listAll(c),
        now: () => new Date(),
      });
    },
    { readOnly: true },
  );
}
