import { getApps, initializeApp } from 'firebase-admin/app';
import { getFirestore } from 'firebase-admin/firestore';
import type { QueryDocumentSnapshot } from 'firebase-admin/firestore';
import type { OverCapSource } from './overcap-handlers';

const STATES = ['pending', 'awaiting_worker'] as const;
const PAGE = 500;

/**
 * The units with an open request: for each open state, a single-field collection-group query read
 * a page at a time in document order (never cut off at one page), each unit named once.
 */
export function realOverCapSource(): OverCapSource {
  if (getApps().length === 0) initializeApp();
  const db = getFirestore();
  return {
    async *unitsWithOpenRequests() {
      const seen = new Set<string>();
      for (const state of STATES) {
        let last: QueryDocumentSnapshot | undefined;
        for (;;) {
          const base = db.collectionGroup('overcapRequests').where('state', '==', state);
          const snap = await (last ? base.startAfter(last) : base).limit(PAGE).get();
          for (const d of snap.docs) {
            const unit = (d.ref.parent.parent as { path: string }).path;
            if (seen.has(unit)) continue;
            seen.add(unit);
            yield unit;
          }
          last = snap.docs[snap.docs.length - 1];
          if (snap.docs.length < PAGE || last === undefined) break;
        }
      }
    },
  };
}
