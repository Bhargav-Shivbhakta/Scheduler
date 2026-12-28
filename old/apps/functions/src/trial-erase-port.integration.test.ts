import type { Firestore } from 'firebase-admin/firestore';
import { expect, it } from 'vitest';
import { enrolmentConfirmationPath, releasedByChangePath } from '@scheduler/engine-booking';
import { readRatePath } from './api-common';
import { exportRatePath } from './reports-export-rate';
import { REMOVED_TESTER, createTrialErasePort } from './trial-erase-port';

type Doc = { id: string; data: Record<string, unknown>; deleted?: boolean };
/** A small Firestore stand-in for `where(...).limit(n).get()` and `ref.update/delete`. */
function fakeDb(cols: Record<string, Doc[]>): Firestore {
  const query = (list: Doc[]) => ({
    where: (field: string, op: string, value: string) =>
      query(
        list.filter((d) =>
          op === 'array-contains'
            ? ((d.data[field] as string[] | undefined) ?? []).includes(value)
            : d.data[field] === value,
        ),
      ),
    limit: () => query(list),
    get: () =>
      Promise.resolve({
        size: list.filter((d) => !d.deleted).length,
        docs: list
          .filter((d) => !d.deleted)
          .map((d) => ({
            id: d.id,
            data: () => d.data,
            ref: {
              delete: () => Promise.resolve(void (d.deleted = true)),
              update: (patch: object) => Promise.resolve(void Object.assign(d.data, patch)),
            },
          })),
      }),
  });
  return { collection: (path: string) => query(cols[path] ?? []) } as unknown as Firestore;
}

it('[R-ACC-022] scrub deletes the tester outbox, including queued emails, and swaps their ID for a placeholder in audit entries it keeps', async () => {
  const outbox: Doc[] = [
    { id: 'o1', data: { recipientId: 'p1' } },
    { id: 'o2', data: { recipientId: 'p1', emailSnapshot: 'x' } },
    { id: 'o3', data: { recipientId: 'p2' } },
  ];
  const audit: Doc[] = [
    { id: 'a1', data: { actorId: 'p1', target: 'orgs/o/people/p1', subjectIds: ['p1'] } },
    { id: 'a2', data: { actorId: 'owner', target: 'orgs/o/people/p1', subjectIds: ['p1'] } },
    { id: 'a3', data: { actorId: 'owner', target: 'orgs/o/people/p2', subjectIds: ['p2'] } },
  ];
  const port = createTrialErasePort(
    fakeDb({ 'orgs/o/outbox': outbox, 'orgs/o/audit': audit }),
    't',
  );
  expect(await port.scrub('o', 'p1')).toEqual({ outbox: 2, audit: 2 });
  expect(outbox.map((d) => d.deleted === true)).toEqual([true, true, false]);
  expect(audit[0]?.data).toEqual({
    actorId: REMOVED_TESTER,
    target: `orgs/o/people/${REMOVED_TESTER}`,
    subjectIds: [REMOVED_TESTER],
  });
  expect(audit[1]?.data.actorId).toBe('owner');
  expect(audit[2]?.data.target).toBe('orgs/o/people/p2');
});

it("[R-ACC-022] the early-leaver erase deletes the T2-012 and T2-014 per-person documents seeded at the paths the code writes, and nobody else's", async () => {
  const personPath = (p: string) => `orgs/o/people/${p}`;
  const docs = new Map<string, object>();
  for (const p of ['p1', 'p2'])
    for (const sub of [
      personPath(p),
      enrolmentConfirmationPath('o', p, 'off1', 't1'),
      exportRatePath({ orgId: 'o', pid: p }),
      readRatePath({ orgId: 'o', pid: p }),
      releasedByChangePath('o', p, 'e1'),
    ])
      docs.set(sub, { n: 1 });
  const db = {
    doc: (path: string) => ({ path }),
    recursiveDelete: ({ path }: { path: string }) => {
      for (const k of [...docs.keys()]) if (k === path || k.startsWith(`${path}/`)) docs.delete(k);
      return Promise.resolve();
    },
  } as unknown as Firestore;
  await createTrialErasePort(db, 't').deletePersonTree('o', 'p1');
  expect([...docs.keys()].filter((k) => k.includes('/p1'))).toEqual([]);
  expect([...docs.keys()].filter((k) => k.includes('/p2'))).toHaveLength(5);
});
