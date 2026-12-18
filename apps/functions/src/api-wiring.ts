import { runReadView } from '@scheduler/platform-firebase';
import { database, realBookingRuntime } from './booking-wiring';
import type { ApiQueries, ApiRuntimes } from './api-common';
import { realRuntime } from './wiring';
import { UNBOUND } from './pepper-bound';

/** The two bounded, indexed queries of the read callables (checklist 23, 37). */
export function realApiQueries(): ApiQueries {
  const db = database();
  const rows = (snap: { docs: { id: string; data(): unknown }[] }) =>
    snap.docs.map((d) => ({ id: d.id, data: d.data() }));
  return {
    // Needs the composite index events (status, startsAt) in firestore.indexes.json.
    async lockedEvents(unitPath, fromIso, toIso, limit) {
      const snap = await db
        .collection(`${unitPath}/events`)
        .where('status', '==', 'locked')
        .where('startsAt', '>=', fromIso)
        .where('startsAt', '<=', toIso)
        .orderBy('startsAt', 'asc')
        .limit(limit)
        .get();
      return rows(snap);
    },
    async ownRequests(unitPath, pid, limit) {
      const snap = await db
        .collection(`${unitPath}/overcapRequests`)
        .where('personId', '==', pid)
        .limit(limit)
        .get();
      return rows(snap);
    },
    async hostedEvents(unitPath, pid, fromIso, toIso, limit) {
      // Needs the composite index events (hostIds array-contains, startsAt) in firestore.indexes.json.
      const snap = await db
        .collection(`${unitPath}/events`)
        .where('hostIds', 'array-contains', pid)
        .where('startsAt', '>=', fromIso)
        .where('startsAt', '<=', toIso)
        .orderBy('startsAt', 'asc')
        .limit(limit)
        .get();
      return rows(snap);
    },
    async hostedOfferings(unitPath, pid, limit) {
      const snap = await db
        .collection(`${unitPath}/offerings`)
        .where('hostIds', 'array-contains', pid)
        .limit(limit)
        .get();
      return rows(snap);
    },
    async firstDocs(collectionPath, limit) {
      return rows(await db.collection(collectionPath).limit(limit).get());
    },
  };
}

export function realApiRuntimes(): ApiRuntimes {
  return {
    identity: realRuntime(UNBOUND),
    booking: realBookingRuntime(),
    queries: realApiQueries(),
    view: (fn) => runReadView(database(), fn),
  };
}
