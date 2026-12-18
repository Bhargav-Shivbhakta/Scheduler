import { beforeEach, expect, it } from 'vitest';
import { listTesters, setTesterRoles } from './trial-roster';
import type { World } from './testing.fakes';
import { ORG, cfg, codeOf, owner, seedOwner, seedTester, trialWorld } from './trial-testing.fakes';

let w: World;
const set = (email: string, grants: unknown) =>
  w.run((d) => setTesterRoles(owner, ORG, { email, grants }, cfg, d));

beforeEach(() => {
  w = trialWorld();
  seedTester(w, 'p1', 'friend@sdsu.edu', ['worker']);
  seedOwner(w);
  seedTester(w, 'p9', 'owner.me@sdsu.edu', ['worker']);
});

it('[R-ACC-021] the owner lists testers with their roles and whether they agreed, from the tester list only', async () => {
  const rows = await w.run((d) => listTesters(ORG, d));
  expect(rows.map((r) => r.pid)).toEqual(['p1', 'p9']);
  expect(rows[0]).toMatchObject({ email: 'friend@sdsu.edu', agreed: false });
  expect(rows[0]?.roles).toEqual([{ unitId: 'u1', roles: ['worker'] }]);
});

it('[R-ACC-021] setting roles changes the membership with previous roles, and an unknown tester is refused', async () => {
  const out = await set('friend@sdsu.edu', [{ unitId: 'u1', role: 'host' }]);
  expect(out.events[0]?.payload).toMatchObject({ roles: ['host'], previousRoles: ['worker'] });
  expect(await w.store.get(`orgs/${ORG}/units/u1/memberships/p1`)).toMatchObject({
    roles: ['host'],
  });
  expect(await codeOf(set('nobody@sdsu.edu', [{ unitId: 'u1', role: 'worker' }]))).toBe(
    'INVALID_INPUT',
  );
  expect(await codeOf(set('friend@gmail.com', [{ unitId: 'u1', role: 'worker' }]))).toBe(
    'WRONG_ACCOUNT',
  );
});

it('[R-ACC-021] the owner own address can only be set to worker; the refusal is audited and nothing changes', async () => {
  const out = await set('owner.me@sdsu.edu', [{ unitId: 'u1', role: 'unit_admin' }]);
  expect(out.value.refused).toBe('OWNER_ONLY_WORKER');
  expect(out.audit[0]?.action).toBe('trialAdmin.refuseOwnerRole');
  expect(await w.store.get(`orgs/${ORG}/units/u1/memberships/p9`)).toMatchObject({
    roles: ['worker'],
  });
});
