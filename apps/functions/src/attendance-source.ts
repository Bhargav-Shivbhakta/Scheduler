import { getApps, initializeApp } from 'firebase-admin/app';
import { getFirestore } from 'firebase-admin/firestore';
import type { CloseOutSource } from '@scheduler/engine-attendance';

/**
 * The Firestore source of the close-out job: slots that are still `assigned` and ended by the
 * cutoff and not flagged `closeOutBlocked` (one collection-group query, ordered by `endsAt`, paged after the last slot path), and
 * the worker of each from its private assignment. Plain reads, hints only: the engine checks
 * every worker again inside its own transaction. A slot that is closed out, confirmed or
 * cancelled leaves `assigned`, so there is no look-back limit and nothing is read twice.
 */
export function realCloseOutSource(): CloseOutSource {
  if (getApps().length === 0) initializeApp();
  const db = getFirestore();
  return {
    async dueWorkers(endedBy, after, limit) {
      let q = db
        .collectionGroup('slots')
        .where('state', '==', 'assigned')
        .where('closeOutBlocked', '==', false)
        .where('endsAt', '<=', endedBy)
        .orderBy('endsAt');
      if (after !== undefined) q = q.startAfter(await db.doc(after).get());
      const slots = (await q.limit(limit).get()).docs;
      const refs = slots.map((d) => db.doc(`${d.ref.path}/private/assignment`));
      const docs = refs.length === 0 ? [] : await db.getAll(...refs);
      const rows = slots.flatMap((d, i) => {
        const personId = docs[i]?.data()?.['assigneeId'];
        const eventPath = d.ref.parent.parent?.path;
        return typeof personId === 'string' && eventPath !== undefined
          ? [{ eventPath, personId, slotPath: d.ref.path }]
          : [];
      });
      const last = slots[slots.length - 1];
      return slots.length === limit && last !== undefined
        ? { rows, next: last.ref.path }
        : { rows };
    },
    async blockedCount() {
      const q = db
        .collectionGroup('slots')
        .where('state', '==', 'assigned')
        .where('closeOutBlocked', '==', true);
      return (await q.count().get()).data().count;
    },
  };
}
