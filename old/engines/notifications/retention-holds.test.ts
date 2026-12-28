import { expect, it } from 'vitest';
import { runOutboxCleanup } from './retention';
import { ORG, World } from './testing.ports.fakes';

const seedOld = (w: World, id: string, extra: object = {}) =>
  w.store.seed(`orgs/${ORG}/outbox/${id}`, {
    status: 'sent',
    recipientId: 'p1',
    unitId: 'u1',
    updatedAt: '2000-01-01T00:00:00.000Z',
    ...extra,
  });
const sweep = (w: World, ids: string[], holds: { holdsOf: () => Promise<never[] | object[]> }) =>
  runOutboxCleanup({
    run: w.run,
    outbox: { listExpired: () => Promise.resolve(ids.map((id) => ({ orgId: ORG, id }))) },
    holds: holds as never,
    now: w.now,
    log: w.log,
  });

it("[R-NOT-042] a hold on one unit keeps that unit's messages and only those", async () => {
  const w = new World();
  seedOld(w, 'a', { unitId: 'u1' });
  seedOld(w, 'b', { unitId: 'u2' });
  const holds = { holdsOf: () => Promise.resolve([{ unitId: 'u1' }]) };
  expect(await sweep(w, ['a', 'b'], holds)).toBe(1);
  expect(w.store.at(`orgs/${ORG}/outbox/a`)).toBeDefined();
  expect(w.store.at(`orgs/${ORG}/outbox/b`)).toBeUndefined();
});

it('[R-NOT-042] an organization whose holds cannot be read is skipped with one ops alert that names no one, however many messages it has', async () => {
  const w = new World();
  for (const id of ['a', 'b', 'c']) seedOld(w, id);
  const holds = { holdsOf: () => Promise.reject(new Error('A legal hold is not valid.')) };
  expect(await sweep(w, ['a', 'b', 'c'], holds)).toBe(0);
  for (const id of ['a', 'b', 'c']) expect(w.store.at(`orgs/${ORG}/outbox/${id}`)).toBeDefined();
  const alerts = w.logs.filter(([m]) => m.startsWith('ops alert: outbox cleanup skipped'));
  expect(alerts).toEqual([
    ['ops alert: outbox cleanup skipped, legal holds could not be read', { orgs: 1 }],
  ]);
  expect(JSON.stringify(w.logs)).not.toMatch(/p1|pw1/);
});
