import { getApps, initializeApp } from 'firebase-admin/app';
import { getFirestore } from 'firebase-admin/firestore';
import type { CloseOutSource } from '@scheduler/engine-attendance';

const MAX_SLOTS = 40;

/**
 * The Firestore source of the close-out job: events that ended in a range (one collection-group
 * query on `endsAt`, ordered, paged after the last path) and the workers whose slot is still
 * `assigned` (a bounded read of the event's slots and their private assignments). Plain reads,
 * hints only: the engine checks every worker again inside its own transaction.
 */
export function realCloseOutSource(): CloseOutSource {
  if (getApps().length === 0) initializeApp();
  const db = getFirestore();
  return {
    async endedEvents(range, afterPath, limit) {
      let q = db
        .collectionGroup('events')
        .where('endsAt', '>=', range.from)
        .where('endsAt', '<', range.to)
        .orderBy('endsAt');
      if (afterPath !== undefined) q = q.startAfter(await db.doc(afterPath).get());
      return (await q.limit(limit).get()).docs.map((d) => d.ref.path);
    },
    async holders(eventPath) {
      const slots = await db
        .collection(`${eventPath}/slots`)
        .where('state', '==', 'assigned')
        .limit(MAX_SLOTS)
        .get();
      const refs = slots.docs.map((d) => db.doc(`${d.ref.path}/private/assignment`));
      const docs = refs.length === 0 ? [] : await db.getAll(...refs);
      const ids = docs.map((d) => d.data()?.['assigneeId']);
      return ids.filter((id): id is string => typeof id === 'string');
    },
  };
}
