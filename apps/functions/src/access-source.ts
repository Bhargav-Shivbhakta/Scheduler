import type { Firestore } from 'firebase-admin/firestore';

/** One worker membership a job found: the unit it is in and the person. */
export interface AccessRow {
  readonly unitPath: string;
  readonly personId: string;
  readonly startsAt: string;
  readonly endsAt: string;
  readonly kind: string;
}

/** What the access jobs and callables read outside a transaction (all paths are full paths). */
export interface AccessSource {
  /** Open memberships whose access ended at or before `nowIso`. */
  ended(nowIso: string, limit: number): Promise<readonly AccessRow[]>;
  /** Open memberships whose access ends in `(nowIso, untilIso]`. */
  endingBetween(nowIso: string, untilIso: string, limit: number): Promise<readonly AccessRow[]>;
  /** Open memberships whose access started in `[sinceIso, nowIso]`. */
  startedBetween(sinceIso: string, nowIso: string, limit: number): Promise<readonly AccessRow[]>;
  /** Open worker memberships of a term, for re-applying the term's end in pages. */
  termWorkers(
    unitPath: string,
    termId: string,
    after: string | null,
    limit: number,
  ): Promise<string[]>;
  adminsOf(unitPath: string): Promise<string[]>;
  zoneOf(orgId: string): Promise<string>;
  /** The org term's last day, or null when the term does not exist. */
  termEndsOn(orgId: string, termId: string): Promise<string | null>;
  /** The day of the unit's last event (org zone date taken from the stored UTC start), or null. */
  lastEventOn(unitPath: string): Promise<string | null>;
  /** The last day of the term that includes `today` (or the next to start), or null when there is none (P-68). */
  currentTermEnd(orgId: string, today: string): Promise<string | null>;
  /** The term that includes `today` (or the next to start) and the unit's offering IDs in it. */
  currentOfferings(
    unitPath: string,
    today: string,
  ): Promise<{ termId: string; ids: string[] } | null>;
}

type Snap = { ref: { path: string }; data(): Record<string, unknown> };

const rowOf = (d: Snap): AccessRow => {
  const parts = d.ref.path.split('/');
  const w = (d.data()['workerAccess'] ?? {}) as Record<string, unknown>;
  return {
    unitPath: parts.slice(0, -2).join('/'),
    personId: parts[parts.length - 1] as string,
    startsAt: String(w['startsAt']),
    endsAt: String(w['endsAt']),
    kind: String(w['kind']),
  };
};

const MAX_SCAN = 500;

type Windows = Pick<AccessSource, 'ended' | 'endingBetween' | 'startedBetween'>;
type UnitReads = Pick<
  AccessSource,
  'termWorkers' | 'adminsOf' | 'lastEventOn' | 'currentOfferings'
>;
type OrgReads = Pick<AccessSource, 'zoneOf' | 'termEndsOn' | 'currentTermEnd'>;

/** Collection-group queries over open memberships, each bounded and served by a composite index. */
function windows(db: Firestore): Windows {
  const rows = async (q: { get(): Promise<{ docs: Snap[] }> }) => (await q.get()).docs.map(rowOf);
  const open = () => db.collectionGroup('memberships').where('active', '==', true);
  return {
    ended: (now, limit) => rows(open().where('workerAccess.endsAt', '<=', now).limit(limit)),
    endingBetween: (now, until, limit) =>
      rows(
        open()
          .where('workerAccess.endsAt', '>', now)
          .where('workerAccess.endsAt', '<=', until)
          .limit(limit),
      ),
    startedBetween: (since, now, limit) =>
      rows(
        open()
          .where('workerAccess.startsAt', '>=', since)
          .where('workerAccess.startsAt', '<=', now)
          .limit(limit),
      ),
  };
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
    async currentTermEnd(orgId, today) {
      return (await currentTerm(db, orgId, today))?.endsOn ?? null;
    },
  };
}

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
    async lastEventOn(unitPath) {
      const q = db.collection(`${unitPath}/events`).orderBy('startsAt', 'desc').limit(1);
      const at = (await q.get()).docs[0]?.data()['startsAt'];
      return typeof at === 'string' ? at.slice(0, 10) : null;
    },
    async currentOfferings(unitPath, today) {
      const orgId = unitPath.split('/')[1] as string;
      const term = await currentTerm(db, orgId, today);
      if (term === null) return null;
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
});

/** The term that includes `today`; when none does, the next one to start (earliest start first). */
async function currentTerm(db: Firestore, orgId: string, today: string) {
  const docs = (await db.collection(`orgs/${orgId}/terms`).limit(MAX_SCAN).get()).docs;
  const terms = docs
    .map((d) => ({ id: d.id, ...(d.data() as { startsOn?: unknown; endsOn?: unknown }) }))
    .filter((t): t is { id: string; startsOn: string; endsOn: string } => {
      return typeof t.startsOn === 'string' && typeof t.endsOn === 'string' && t.endsOn >= today;
    })
    .sort((a, b) => a.startsOn.localeCompare(b.startsOn));
  return terms[0] ?? null;
}
