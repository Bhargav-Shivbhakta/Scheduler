import type { Firestore } from 'firebase-admin/firestore';
import type { AccessSource } from './access-source';
import { windows } from './access-source-windows';

const MAX_SCAN = 500;
const DAY = 86_400_000;

type UnitReads = Pick<AccessSource, 'termWorkers' | 'adminsOf'>;
type TermReads = Pick<AccessSource, 'lastEventOn' | 'currentOfferings'>;
type OrgReads = Pick<AccessSource, 'zoneOf' | 'termEndsOn' | 'termEndContaining'>;

type TermRow = { id: string; startsOn: string; endsOn: string };

/** Terms of the org with valid dates, earliest start first. */
async function termsOf(db: Firestore, orgId: string): Promise<TermRow[]> {
  const docs = (await db.collection(`orgs/${orgId}/terms`).limit(MAX_SCAN).get()).docs;
  return docs
    .map((d) => ({ id: d.id, ...(d.data() as { startsOn?: unknown; endsOn?: unknown }) }))
    .filter((t): t is TermRow => typeof t.startsOn === 'string' && typeof t.endsOn === 'string')
    .sort((a, b) => a.startsOn.localeCompare(b.startsOn));
}

function orgReads(db: Firestore): OrgReads {
  return {
    async zoneOf(orgId) {
      const zone = (await db.doc(`orgs/${orgId}/public/profile`).get()).data()?.['timezone'];
      if (typeof zone !== 'string' || zone === '') throw new Error('RECORD_INVALID: time zone');
      return zone;
    },
    async termEndsOn(orgId, termId) {
      const v = (await db.doc(`orgs/${orgId}/terms/${termId}`).get()).data()?.['endsOn'];
      return typeof v === 'string' ? v : null;
    },
    async termEndContaining(orgId, date) {
      const hit = (await termsOf(db, orgId)).find((t) => t.startsOn <= date && date <= t.endsOn);
      return hit?.endsOn ?? null;
    },
  };
}

/** The org-zone calendar date of an instant. */
const dateIn = (iso: string, zone: string): string =>
  new Intl.DateTimeFormat('en-CA', {
    timeZone: zone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(new Date(iso));

function unitReads(db: Firestore): UnitReads {
  return {
    async termWorkers(unitPath, termId, after, limit) {
      let q = db
        .collection(`${unitPath}/memberships`)
        .where('workerAccess.termIds', 'array-contains', termId)
        .orderBy('__name__');
      if (after !== null) q = q.startAfter(after);
      return (await q.limit(limit).get()).docs.map((d) => d.id);
    },
    async adminsOf(unitPath) {
      const snap = await db
        .collection(`${unitPath}/memberships`)
        .where('active', '==', true)
        .where('roles', 'array-contains', 'unit_admin')
        .limit(MAX_SCAN)
        .get();
      return snap.docs.map((d) => d.id);
    },
  };
}

function termReads(db: Firestore): TermReads {
  return {
    async lastEventOn(unitPath, termId, zone) {
      const orgId = unitPath.split('/')[1] as string;
      const term = (await termsOf(db, orgId)).find((t) => t.id === termId);
      if (term === undefined) return null;
      const from = new Date(Date.parse(`${term.startsOn}T00:00:00Z`) - DAY).toISOString();
      const to = new Date(Date.parse(`${term.endsOn}T00:00:00Z`) + 2 * DAY).toISOString();
      const q = db
        .collection(`${unitPath}/events`)
        .where('startsAt', '>=', from)
        .where('startsAt', '<=', to)
        .orderBy('startsAt', 'desc')
        .limit(1);
      const at = (await q.get()).docs[0]?.data()['startsAt'];
      return typeof at === 'string' ? dateIn(at, zone) : null;
    },
    async currentOfferings(unitPath, today) {
      const orgId = unitPath.split('/')[1] as string;
      const term = (await termsOf(db, orgId)).find((t) => t.endsOn >= today);
      if (term === undefined) return null;
      const q = db.collection(`${unitPath}/offerings`).where('termId', '==', term.id);
      return { termId: term.id, ids: (await q.limit(MAX_SCAN).get()).docs.map((d) => d.id) };
    },
  };
}

/** The Firestore implementation; every query is bounded and uses a composite index (see firestore.indexes.json). */
export const firestoreAccessSource = (db: Firestore): AccessSource => ({
  ...windows(db),
  ...orgReads(db),
  ...unitReads(db),
  ...termReads(db),
});
