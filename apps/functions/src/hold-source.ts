import { getApps, initializeApp } from 'firebase-admin/app';
import { getFirestore } from 'firebase-admin/firestore';
import type { QueryDocumentSnapshot } from 'firebase-admin/firestore';
import type { HeldSlotSource } from '@scheduler/engine-booking';

const PAGE = 500;

/** Slots with `held == true`: one single-field collection-group query, read a page at a time. */
export function realHeldSlotSource(): HeldSlotSource {
  if (getApps().length === 0) initializeApp();
  const db = getFirestore();
  return {
    async *heldSlots() {
      let last: QueryDocumentSnapshot | undefined;
      for (;;) {
        const base = db.collectionGroup('slots').where('held', '==', true);
        const snap = await (last ? base.startAfter(last) : base).limit(PAGE).get();
        for (const d of snap.docs) yield d.ref.path;
        last = snap.docs[snap.docs.length - 1];
        if (snap.docs.length < PAGE || last === undefined) return;
      }
    },
  };
}
