import { getApps, initializeApp } from 'firebase-admin/app';
import { getFirestore } from 'firebase-admin/firestore';
import type { OverCapSource } from './overcap-handlers';

const STATES = ['pending', 'awaiting_worker'] as const;
const LIMIT = 500;

/** The units with an open request: one single-field collection-group query per open state. */
export function realOverCapSource(): OverCapSource {
  if (getApps().length === 0) initializeApp();
  const db = getFirestore();
  return {
    async unitsWithOpenRequests() {
      const units = new Set<string>();
      for (const state of STATES) {
        const snap = await db
          .collectionGroup('overcapRequests')
          .where('state', '==', state)
          .limit(LIMIT)
          .get();
        for (const d of snap.docs) units.add((d.ref.parent.parent as { path: string }).path);
      }
      return [...units];
    },
  };
}
