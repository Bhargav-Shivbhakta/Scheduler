import type { Firestore } from 'firebase-admin/firestore';
import { fromFirestore } from './firestore-tx';
import { runSnapshot } from './snapshot';
import type { SnapshotReader } from './snapshot';

/** A snapshot read plus the person's membership documents (still no write method at all). */
export interface ReadView extends SnapshotReader {
  listMemberships(
    orgId: string,
    pid: string,
  ): Promise<readonly { readonly unitId: string; readonly data: unknown }[]>;
}

const isMembershipPath = (path: string, orgId: string, pid: string): boolean => {
  const p = path.split('/');
  return (
    p.length === 6 && p[1] === orgId && p[2] === 'units' && p[4] === 'memberships' && p[5] === pid
  );
};

/**
 * Plain reads outside any transaction, for work that only decides who to tell (no lock is taken,
 * so it can never slow a claim down). A result is a hint: the claim itself decides again.
 */
export function runReadView<T>(db: Firestore, fn: (r: ReadView) => Promise<T>): Promise<T> {
  return runSnapshot(db, (r) =>
    fn({
      ...r,
      async listMemberships(orgId, pid) {
        const snap = await db
          .collectionGroup('memberships')
          .where('orgId', '==', orgId)
          .where('personId', '==', pid)
          .get();
        return snap.docs
          .filter((d) => isMembershipPath(d.ref.path, orgId, pid))
          .map((d) => ({
            unitId: (d.ref.parent.parent as { id: string }).id,
            data: fromFirestore<unknown>(d.data()),
          }));
      },
    }),
  );
}
