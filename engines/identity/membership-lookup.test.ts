import { expect, it } from 'vitest';
import { releaseOnRemoval } from './removal';
import { makeWorld, seedWorld } from './testing.fakes';
import { appointAdmin } from './units';
import type { Ctx } from './types';

const oa: Ctx = { orgId: 'orgA', pid: 'padmin', oa: true, units: {} };
const unitAdmin: Ctx = { orgId: 'orgA', pid: 'pu1', oa: false, units: { u1: ['unit_admin'] } };

it('[R-HRS-051] every membership write carries orgId and personId, so a person is found without unit documents', async () => {
  const w = makeWorld();
  seedWorld(w);
  await w.run((d) => appointAdmin(oa, 'orgs/orgA/units/u2', 'pw1', d));
  expect(await w.store.get('orgs/orgA/units/u2/memberships/pw1')).toMatchObject({
    orgId: 'orgA',
    personId: 'pw1',
  });
  await w.run((d) => releaseOnRemoval(unitAdmin, 'orgs/orgA/units/u1', 'pw1', d));
  expect(await w.store.get('orgs/orgA/units/u1/memberships/pw1')).toMatchObject({
    active: false,
    orgId: 'orgA',
    personId: 'pw1',
  });
});
