import type { Firestore } from 'firebase-admin/firestore';
import type { HoldPort, OutboxHold } from '@scheduler/engine-notifications';

const MAX_HOLDS = 200;

/**
 * Legal holds live at `orgs/{org}/legalHolds/{id}` with a `category`, a `subjectId` or both.
 * More holds than the limit, or a hold that is not understood, holds everything (fail closed):
 * a record we cannot be sure about is never deleted.
 */
export function createHoldPort(db: Firestore): HoldPort {
  return {
    async holdsOf(orgId) {
      const snap = await db
        .collection(`orgs/${orgId}/legalHolds`)
        .limit(MAX_HOLDS + 1)
        .get();
      if (snap.size > MAX_HOLDS) throw new Error('too many legal holds to read');
      return snap.docs.map((d) => holdOf(d.data()));
    },
  };
}

function holdOf(raw: Record<string, unknown>): OutboxHold {
  const text = (v: unknown) => (typeof v === 'string' && v !== '' ? v : undefined);
  const category = text(raw['category']);
  const subjectId = text(raw['subjectId']);
  const clean = (category !== undefined) !== (raw['category'] !== undefined);
  const cleanSubject = (subjectId !== undefined) !== (raw['subjectId'] !== undefined);
  if (clean || cleanSubject) return {};
  return {
    ...(category !== undefined ? { category } : {}),
    ...(subjectId !== undefined ? { subjectId } : {}),
  };
}
