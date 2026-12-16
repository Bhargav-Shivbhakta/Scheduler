import type { Firestore } from 'firebase-admin/firestore';
import { fromFirestore } from './firestore-tx';

/** What a snapshot read can do: read documents, never write (the type has no write methods). */
export interface SnapshotReader {
  get<T>(path: string): Promise<T | undefined>;
  listAll<T>(collectionPath: string): Promise<{ id: string; data: T }[]>;
  now(): Date;
}

const MAX_LIST_ALL = 500;

/**
 * Runs `fn` with plain reads made outside any transaction: no read lock is taken, so listing
 * candidates can never block or abort a claim in progress (a read-only transaction was tried
 * first, and under 60 racing workers in the emulator it made every claim wait on locks). Each
 * document is read consistently, but two reads may see different moments, so the result is a
 * hint only: the claim itself re-reads and decides inside its own transaction.
 */
export function runSnapshot<T>(db: Firestore, fn: (r: SnapshotReader) => Promise<T>): Promise<T> {
  return fn({
    now: () => new Date(),
    async get<D>(path: string) {
      const snap = await db.doc(path).get();
      return snap.exists ? fromFirestore<D>(snap.data()) : undefined;
    },
    async listAll<D>(collectionPath: string) {
      const snap = await db
        .collection(collectionPath)
        .limit(MAX_LIST_ALL + 1)
        .get();
      if (snap.docs.length > MAX_LIST_ALL) throw new Error('TOO_MANY_DOCUMENTS: ' + collectionPath);
      return snap.docs.map((d) => ({ id: d.id, data: fromFirestore<D>(d.data()) }));
    },
  });
}
