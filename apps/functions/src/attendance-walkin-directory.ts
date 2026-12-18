import { getApps, initializeApp } from 'firebase-admin/app';
import { getFirestore } from 'firebase-admin/firestore';
import type { Candidate, WalkInDirectory } from '@scheduler/engine-attendance';

const MAX_MEMBERS = 500;

/**
 * The walk-in search source (R-CHK-038): the unit's active workers whose display name contains the
 * typed letters. It reads names, never an ID number, an address or a status, and it caps the
 * unit's roster so a huge unit fails closed rather than scanning without limit.
 */
export function realWalkInDirectory(): WalkInDirectory {
  if (getApps().length === 0) initializeApp();
  const db = getFirestore();
  return {
    async find({ orgId, unitId }, query, exclude, limit): Promise<readonly Candidate[]> {
      const snap = await db
        .collection(`orgs/${orgId}/units/${unitId}/memberships`)
        .where('roles', 'array-contains', 'worker')
        .limit(MAX_MEMBERS + 1)
        .get();
      if (snap.docs.length > MAX_MEMBERS) throw new Error('TOO_MANY_DOCUMENTS: memberships');
      const active = snap.docs.filter((d) => (d.data() as { active?: unknown }).active === true);
      const ids = active.map((d) => d.id).filter((id) => !exclude.includes(id));
      const people =
        ids.length === 0
          ? []
          : await db.getAll(...ids.map((id) => db.doc(`orgs/${orgId}/people/${id}`)));
      const needle = query.toLowerCase();
      const out: Candidate[] = [];
      people.forEach((p, i) => {
        const name = (p.data() as { displayName?: unknown } | undefined)?.displayName;
        const id = ids[i];
        if (typeof name === 'string' && id !== undefined && name.toLowerCase().includes(needle))
          out.push({ personId: id, displayName: name });
      });
      return out.sort((a, b) => a.displayName.localeCompare(b.displayName)).slice(0, limit);
    },
  };
}
