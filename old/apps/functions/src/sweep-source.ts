import { getApps, initializeApp } from 'firebase-admin/app';
import { getFirestore } from 'firebase-admin/firestore';
import type { SweepSource } from './booking-sweeper';

const LIMIT = 200;

/**
 * The Firestore source of the sweeper: events with `status == 'changing'` (one collection-group
 * query on a single field) and the domain event whose payload names that event and version.
 */
export function realSweepSource(): SweepSource {
  if (getApps().length === 0) initializeApp();
  const db = getFirestore();
  return {
    async changing() {
      const snap = await db
        .collectionGroup('events')
        .where('status', '==', 'changing')
        .limit(LIMIT)
        .get();
      return snap.docs.map((d) => {
        const e = d.data();
        return {
          path: d.ref.path,
          status: String(e['status']),
          changingSince: typeof e['changingSince'] === 'string' ? e['changingSince'] : null,
          version: e['version'] as number,
        };
      });
    },
    async domainEventFor(path, version) {
      const orgId = path.split('/')[1] as string;
      const snap = await db
        .collection(`orgs/${orgId}/domainEvents`)
        .where('payload.path', '==', path)
        .get();
      const hit = snap.docs.find((d) => {
        const e = d.data();
        const kind = e['type'] === 'event.changed' || e['type'] === 'event.cancelling';
        return kind && e['payload']?.['version'] === version;
      });
      return hit?.id;
    },
  };
}
