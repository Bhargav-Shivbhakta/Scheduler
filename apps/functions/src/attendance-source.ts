import { getApps, initializeApp } from 'firebase-admin/app';
import { getFirestore } from 'firebase-admin/firestore';
import type { CloseOutSource, OpenSource, SubstitutionSource } from '@scheduler/engine-attendance';

/**
 * The Firestore source of the close-out job: slots that are still `assigned` and whose check-in window
 * closed by the cutoff and not flagged `closeOutBlocked` (one collection-group query, ordered by `checkInClosesAt`, paged after the last slot path), and
 * the worker of each from its private assignment. Plain reads, hints only: the engine checks
 * every worker again inside its own transaction. A slot that is closed out, confirmed or
 * cancelled leaves `assigned`, so there is no look-back limit and nothing is read twice.
 */
export function realCloseOutSource(): CloseOutSource {
  if (getApps().length === 0) initializeApp();
  const db = getFirestore();
  return {
    async dueWorkers(closedBy, after, limit) {
      let q = db
        .collectionGroup('slots')
        .where('state', '==', 'assigned')
        .where('closeOutBlocked', '==', false)
        .where('checkInClosesAt', '<=', closedBy)
        .orderBy('checkInClosesAt');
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

const PAGE = (docs: { ref: { path: string } }[], limit: number) => {
  const last = docs[docs.length - 1];
  const paths = docs.map((d) => d.ref.path);
  return docs.length === limit && last !== undefined ? { paths, next: last.ref.path } : { paths };
};

/**
 * Events whose check-in window may need opening now: locked, starting inside `[from, to]`
 * (one collection-group query ordered by start; the engine checks each again, R-CHK-032).
 */
export function realOpenSource(): OpenSource {
  if (getApps().length === 0) initializeApp();
  const db = getFirestore();
  return {
    async dueEvents(from, to, after, limit) {
      let q = db
        .collectionGroup('events')
        .where('status', '==', 'locked')
        .where('startsAt', '>=', from)
        .where('startsAt', '<=', to)
        .orderBy('startsAt');
      if (after !== undefined) q = q.startAfter(await db.doc(after).get());
      return PAGE((await q.limit(limit).get()).docs, limit);
    },
  };
}

/** Pending walk-ins whose decision time passed (R-CHK-039); the engine re-reads each. */
export function realSubstitutionSource(): SubstitutionSource {
  if (getApps().length === 0) initializeApp();
  const db = getFirestore();
  return {
    async dueSubstitutions(now, after, limit) {
      let q = db
        .collectionGroup('substitutions')
        .where('status', '==', 'pending')
        .where('expiresAt', '<=', now)
        .orderBy('expiresAt');
      if (after !== undefined) q = q.startAfter(await db.doc(after).get());
      return PAGE((await q.limit(limit).get()).docs, limit);
    },
  };
}
