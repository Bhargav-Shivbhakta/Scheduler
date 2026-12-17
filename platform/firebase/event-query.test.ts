import type { Firestore } from 'firebase-admin/firestore';
import { describe, expect, it } from 'vitest';
import { createDueForLockQuery } from './event-query';

function fake() {
  const calls: unknown[][] = [];
  const query = {
    where: (...a: unknown[]) => (calls.push(['where', ...a]), query),
    orderBy: (...a: unknown[]) => (calls.push(['orderBy', ...a]), query),
    limit: (n: number) => (calls.push(['limit', n]), query),
    get: () => Promise.resolve({ docs: [{ ref: { path: 'orgs/o1/units/u1/events/e1' } }] }),
  };
  const db = { collectionGroup: (name: string) => (calls.push(['group', name]), query) };
  return { db: db as unknown as Firestore, calls };
}

describe('createDueForLockQuery', () => {
  it('asks for scheduled events whose lock time has passed, oldest first, capped', async () => {
    const { db, calls } = fake();
    const found = await createDueForLockQuery(db).dueForLock('2027-03-07T18:00:00.000Z', 50);
    expect(found).toEqual([{ path: 'orgs/o1/units/u1/events/e1' }]);
    expect(calls).toEqual([
      ['group', 'events'],
      ['where', 'status', '==', 'scheduled'],
      ['where', 'lockAt', '<=', '2027-03-07T18:00:00.000Z'],
      ['orderBy', 'lockAt', 'asc'],
      ['limit', 50],
    ]);
  });

  it('refuses a limit that is not a whole number of 1 or more', async () => {
    const { db } = fake();
    for (const bad of [0, -1, 1.5, Number.NaN]) {
      await expect(createDueForLockQuery(db).dueForLock('x', bad)).rejects.toThrow(/INVALID_LIMIT/);
    }
  });
});
