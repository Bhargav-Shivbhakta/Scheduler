import type { Firestore } from 'firebase-admin/firestore';
import { eligibleAmong } from '@scheduler/engine-booking';
import type { AudiencePort } from '@scheduler/engine-notifications';
import { parseEventPath } from '@scheduler/engine-notifications';
import { runReadView } from '@scheduler/platform-firebase';

/** Workers checked together; each group reads on its own, so a page of 200 takes ten rounds. */
const GROUP = 20;
const PARALLEL = 10;

interface Member {
  readonly roles?: unknown;
  readonly active?: unknown;
  readonly personId?: unknown;
}

const isActiveWorker = (m: Member): boolean =>
  m.active === true && Array.isArray(m.roles) && m.roles.includes('worker');

const groups = (ids: readonly string[]): string[][] =>
  Array.from({ length: Math.ceil(ids.length / GROUP) }, (_, i) =>
    ids.slice(i * GROUP, (i + 1) * GROUP),
  );

/** Rules decides, on server-side data read through Booking, who could claim a slot now (R-ALR-007). */
async function eligibleIn(db: Firestore, eventPath: string, ids: readonly string[]) {
  const found: string[][] = [];
  const todo = groups(ids);
  for (let i = 0; i < todo.length; i += PARALLEL)
    found.push(
      ...(await Promise.all(
        todo
          .slice(i, i + PARALLEL)
          .map((g) => runReadView(db, (r) => eligibleAmong(r, eventPath, g))),
      )),
    );
  return found.flat();
}

/**
 * Audiences for the fan-out jobs. `eligible` pages through the unit's memberships and keeps the
 * workers Rules says could claim a slot of the event; `workers` pages through every active worker
 * of the organization. A page is bounded by `limit`, and `next` is null on the last one.
 */
// @rule R-NOT-030
export function createAudiencePort(db: Firestore): AudiencePort {
  return {
    async eligibleWorkers(orgId, target, cursor, limit) {
      const ref = parseEventPath(target);
      if (ref.orgId !== orgId) throw new Error('AUDIENCE_TARGET_MISMATCH');
      // While a change is being applied the workers' eligibility is not settled: wait (L10-1).
      const event = await db.doc(ref.path).get();
      if ((event.data() as { status?: unknown } | undefined)?.status === 'changing')
        return { personIds: [], next: cursor, hold: true as const };
      let q = db.collection(`orgs/${orgId}/units/${ref.unitId}/memberships`).orderBy('__name__');
      if (cursor !== null) q = q.startAfter(cursor);
      const snap = await q.limit(limit).get();
      const ids = snap.docs.filter((d) => isActiveWorker(d.data() as Member)).map((d) => d.id);
      const last = snap.docs.at(-1)?.id;
      return {
        personIds: await eligibleIn(db, ref.path, ids),
        next: snap.docs.length === limit && last !== undefined ? last : null,
      };
    },
    async activeWorkers(orgId, cursor, limit) {
      // Only worker rows, so a person whose rows straddle a page boundary is already listed.
      let q = db
        .collectionGroup('memberships')
        .where('orgId', '==', orgId)
        .where('active', '==', true)
        .where('roles', 'array-contains', 'worker')
        .orderBy('personId');
      if (cursor !== null) q = q.startAfter(cursor);
      const snap = await q.limit(limit).get();
      const rows = snap.docs.map((d) => d.data() as Member);
      const ids = rows.filter(isActiveWorker).map((m) => String(m.personId));
      const last = rows.at(-1)?.personId;
      return {
        personIds: [...new Set(ids)],
        next: rows.length === limit && typeof last === 'string' ? last : null,
      };
    },
  };
}
