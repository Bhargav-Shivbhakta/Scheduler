import type { Firestore } from 'firebase-admin/firestore';
import { expect, it } from 'vitest';
import {
  createDeviceIndex,
  createJobIndex,
  createOutboxIndex,
  createOutboxRetentionIndex,
} from './outbox-query';

function fake(path: string) {
  const calls: unknown[][] = [];
  const query = {
    where: (...a: unknown[]) => (calls.push(['where', ...a]), query),
    orderBy: (...a: unknown[]) => (calls.push(['orderBy', ...a]), query),
    limit: (n: number) => (calls.push(['limit', n]), query),
    get: () => Promise.resolve({ docs: [{ ref: { path } }] }),
  };
  const db = { collectionGroup: (name: string) => (calls.push(['group', name]), query) };
  return { db: db as unknown as Firestore, calls };
}

it('[R-NOT-016] lists queued and sending messages that are due, oldest first, capped', async () => {
  const { db, calls } = fake('orgs/o1/outbox/e1_unfilled_72_p1');
  const found = await createOutboxIndex(db).listDue('2027-03-07T18:00:00.000Z', 500);
  expect(found).toEqual([{ orgId: 'o1', id: 'e1_unfilled_72_p1' }]);
  expect(calls).toEqual([
    ['group', 'outbox'],
    ['where', 'status', 'in', ['queued', 'sending']],
    ['where', 'sendAfter', '<=', '2027-03-07T18:00:00.000Z'],
    ['orderBy', 'sendAfter', 'asc'],
    ['limit', 500],
  ]);
});

it('lists open fan-out jobs, oldest first, capped', async () => {
  const { db, calls } = fake('orgs/o1/notificationJobs/e1_slots_open');
  expect(await createJobIndex(db).listOpen(20)).toEqual([{ orgId: 'o1', id: 'e1_slots_open' }]);
  expect(calls).toEqual([
    ['group', 'notificationJobs'],
    ['where', 'done', '==', false],
    ['orderBy', 'createdAt', 'asc'],
    ['limit', 20],
  ]);
});

it('refuses a limit that is not a whole number of 1 or more, and a path it does not know', async () => {
  const { db } = fake('orgs/o1/outbox/m1');
  for (const bad of [0, -1, 1.5, Number.NaN]) {
    await expect(createOutboxIndex(db).listDue('x', bad)).rejects.toThrow(/INVALID_LIMIT/);
    await expect(createJobIndex(db).listOpen(bad)).rejects.toThrow(/INVALID_LIMIT/);
  }
  const odd = fake('orgs/o1/elsewhere/m1');
  await expect(createOutboxIndex(odd.db).listDue('x', 5)).rejects.toThrow('UNEXPECTED_PATH');
});

it('lists device records past their expiry, oldest first, capped', async () => {
  const { db, calls } = fake('orgs/o1/people/p1/devices/d2');
  expect(await createDeviceIndex(db).listExpired('2027-03-07T18:00:00.000Z', 500)).toEqual([
    { orgId: 'o1', pid: 'p1', slot: 'd2' },
  ]);
  expect(calls).toEqual([
    ['group', 'devices'],
    ['where', 'expiresAt', '<=', '2027-03-07T18:00:00.000Z'],
    ['orderBy', 'expiresAt', 'asc'],
    ['limit', 500],
  ]);
  const odd = fake('orgs/o1/elsewhere/d2');
  await expect(createDeviceIndex(odd.db).listExpired('x', 5)).rejects.toThrow('UNEXPECTED_PATH');
  await expect(createDeviceIndex(db).listExpired('x', 0)).rejects.toThrow('INVALID_LIMIT');
});

it('[R-NOT-028] lists finished messages last changed before the cutoff, oldest first, capped', async () => {
  const { db, calls } = fake('orgs/o1/outbox/m1');
  const found = await createOutboxRetentionIndex(db).listExpired('2027-02-01T00:00:00.000Z', 500);
  expect(found).toEqual([{ orgId: 'o1', id: 'm1' }]);
  expect(calls).toEqual([
    ['group', 'outbox'],
    ['where', 'status', 'in', ['sent', 'suppressed', 'failed', 'cancelled']],
    ['where', 'updatedAt', '<=', '2027-02-01T00:00:00.000Z'],
    ['orderBy', 'updatedAt', 'asc'],
    ['limit', 500],
  ]);
});
