import { beforeEach, expect, it } from 'vitest';
import { addTester } from './trial-admin';
import { closeExpiredWorker } from './access-close';
import { setClock } from './access.testing.fakes';
import type { World } from './testing.fakes';
import { ORG, PEPPER, cfg, owner, seedOwner, trialWorld, worker } from './trial-testing.fakes';

let w: World;
const add = (email: string, grants: unknown) =>
  w.run((d) =>
    addTester(owner, ORG, { email, grants, consentRecordedAt: '2026-01-04' }, cfg, {
      ...d,
      ownerPepper: PEPPER,
    }),
  );

beforeEach(() => {
  w = trialWorld();
  seedOwner(w);
});

it('[R-ACC-021] a tester added as a worker carries the trial as the access window, so the worker role survives the session', async () => {
  const out = await add('friend.two@sdsu.edu', worker);
  const m = await w.store.get<{ workerAccess: { startsAt: string; endsAt: string } }>(
    `orgs/${ORG}/units/u1/memberships/${out.value.pid}`,
  );
  expect(m?.workerAccess.endsAt).toBe(
    ((await w.store.get<{ trialEndsAt: Date }>(`orgs/${ORG}`))?.trialEndsAt as Date).toISOString(),
  );
  const host = await add('friend.three@sdsu.edu', [{ unitId: 'u1', role: 'host' }]);
  const h = await w.store.get<Record<string, unknown>>(
    `orgs/${ORG}/units/u1/memberships/${host.value.pid}`,
  );
  expect(h).not.toHaveProperty('workerAccess');
});

it('[R-ACC-035] the close job leaves a trial worker open until the exact trial end and closes at that instant (end exclusive)', async () => {
  const out = await add('friend.four@sdsu.edu', worker);
  const unitPath = `orgs/${ORG}/units/u1`;
  const end = (await w.store.get<{ trialEndsAt: Date }>(`orgs/${ORG}`))?.trialEndsAt as Date;
  setClock(w, end.toISOString());
  w.tick(-1);
  const before = await w.run((d) => closeExpiredWorker(unitPath, out.value.pid, d));
  expect(before.value).toEqual({ closed: false, why: 'not_due' });
  w.tick(1);
  const at = await w.run((d) => closeExpiredWorker(unitPath, out.value.pid, d));
  expect(at.value).toMatchObject({ closed: true });
});
