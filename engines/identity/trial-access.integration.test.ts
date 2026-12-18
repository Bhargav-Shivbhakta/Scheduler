import { beforeEach, expect, it } from 'vitest';
import { addTester } from './trial-admin';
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
