import type { Firestore } from 'firebase-admin/firestore';
import { parseEventPath, sha256Hex } from '@scheduler/engine-notifications';
import type { FeedItem, FeedPort } from '@scheduler/engine-notifications';

const DAY = 86_400_000;
/** Assignments from the last day on; the engine refuses more than 500 items, this stays below. */
const MAX_ITEMS = 200;

type Data = Record<string, unknown> | undefined;
const read = async (db: Firestore, path: string): Promise<Data> =>
  (await db.doc(path).get()).data() as Data;

interface Booked {
  readonly slotPath: string;
  readonly startsAt: number;
  readonly endsAt: number;
}

const isBooked = (a: unknown): a is Booked => {
  const b = a as Partial<Booked> | null;
  return (
    typeof b?.slotPath === 'string' &&
    Number.isSafeInteger(b.startsAt) &&
    Number.isSafeInteger(b.endsAt)
  );
};

/** Active while the person holds a worker or host role in some unit (R-NOT-013 revocation). */
async function holdsRole(db: Firestore, orgId: string, pid: string): Promise<boolean> {
  const person = await read(db, `orgs/${orgId}/people/${pid}`);
  if (person?.['status'] !== 'active') return false;
  const snap = await db
    .collectionGroup('memberships')
    .where('orgId', '==', orgId)
    .where('personId', '==', pid)
    .get();
  return snap.docs.some((d) => {
    const m = d.data() as { active?: unknown; roles?: unknown };
    const roles = Array.isArray(m.roles) ? m.roles : [];
    return m.active === true && (roles.includes('worker') || roles.includes('host'));
  });
}

async function nameOf(db: Firestore, orgId: string, collection: string, id: unknown) {
  return typeof id === 'string' ? await read(db, `orgs/${orgId}/${collection}/${id}`) : undefined;
}

/** Summary and room of one assignment: course and kind, and the room's name; nothing else. */
async function itemOf(db: Firestore, orgId: string, pid: string, a: Booked): Promise<FeedItem> {
  const ref = parseEventPath(a.slotPath);
  const event = await read(db, ref.path);
  const offering = await read(
    db,
    `orgs/${orgId}/units/${ref.unitId}/offerings/${String(event?.['offeringId'])}`,
  );
  const ids = Array.isArray(event?.['locationIds']) ? (event['locationIds'] as unknown[]) : [];
  const room = await nameOf(db, orgId, 'locations', ids[0]);
  const course = `${String(offering?.['subject'] ?? 'Course')} ${String(offering?.['catalog'] ?? '')}`;
  return {
    uid: sha256Hex(`${a.slotPath}:${pid}`).slice(0, 32),
    summary: `${course.trim()} ${String(event?.['kind'] ?? 'shift')}`,
    room: typeof room?.['name'] === 'string' ? room['name'] : '',
    startsAt: new Date(a.startsAt).toISOString(),
    endsAt: new Date(a.endsAt).toISOString(),
  };
}

/**
 * The person's own assignments, read from their booking records: course, kind, room, start and
 * end. No hours, no host, no other person (Legal N10-5). `active` is false once the person is
 * removed or holds no worker or host role, which ends the feed at the next request.
 */
export function createFeedPort(db: Firestore, now: () => number): FeedPort {
  return {
    async ownAssignments(orgId, pid) {
      if (!(await holdsRole(db, orgId, pid))) return { active: false, items: [] };
      const records = await db.collection(`orgs/${orgId}/people/${pid}/booking`).limit(50).get();
      const mine = records.docs
        .flatMap((d) => (d.data() as { assignments?: unknown[] }).assignments ?? [])
        .filter(isBooked)
        .filter((a) => a.endsAt >= now() - DAY)
        .sort((x, y) => x.startsAt - y.startsAt)
        .slice(0, MAX_ITEMS);
      return { active: true, items: await Promise.all(mine.map((a) => itemOf(db, orgId, pid, a))) };
    },
  };
}
