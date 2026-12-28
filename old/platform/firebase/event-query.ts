import type { Firestore } from 'firebase-admin/firestore';

/**
 * Events still waiting to lock whose lock time has passed (flow 3): one collection-group query
 * on `events`, `status == 'scheduled'` and `lockAt <= now`, oldest first and capped, so a
 * backlog is worked off over several runs. Needs the composite index in `firestore.indexes.json`.
 */
export function createDueForLockQuery(db: Firestore) {
  return {
    async dueForLock(nowIso: string, limit: number): Promise<readonly { readonly path: string }[]> {
      if (!Number.isSafeInteger(limit) || limit < 1) throw new Error('INVALID_LIMIT: 1 or more');
      const snap = await db
        .collectionGroup('events')
        .where('status', '==', 'scheduled')
        .where('lockAt', '<=', nowIso)
        .orderBy('lockAt', 'asc')
        .limit(limit)
        .get();
      return snap.docs.map((d) => ({ path: d.ref.path }));
    },
  };
}
