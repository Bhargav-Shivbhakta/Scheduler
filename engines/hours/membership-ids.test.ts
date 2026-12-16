import { expect, it } from 'vitest';
import { allocationFor, setAllocation } from './allocation';
import { readUnitHours } from './reads';
import { ledgerView } from './view';
import { PERSON, UNIT_PATH, WEEK, admin, codeOf, makeWorld, type World } from './testing.fakes';

const M = `${UNIT_PATH}/memberships/pw1`;
const worker = { roles: ['worker'], active: true, defaultGradingMinutesPerWeek: 600 };
const view = (w: World) => w.run((tx) => ledgerView(tx, PERSON, WEEK));

it('[R-HRS-051] a membership stored at another person path is ignored, whatever its fields say', async () => {
  const w = makeWorld();
  // claims to be pw1 in org A but sits at pw2's path, or at another organization's path
  w.store.seed(`${UNIT_PATH}/memberships/pw2`, { orgId: 'orgA', personId: 'pw1', ...worker });
  w.store.seed('orgs/orgB/units/u1/memberships/pw1', { orgId: 'orgA', personId: 'pw1', ...worker });
  expect(await view(w)).toEqual({ allocatedMinutes: 900, workMinutes: 0 }); // 600 + 300 as before
});

it('[R-HRS-051] a membership missing orgId or personId is refused, never silently dropped', async () => {
  for (const ids of [
    {},
    { orgId: 'orgA' },
    { personId: 'pw1' },
    { orgId: 'orgB', personId: 'pw1' },
  ]) {
    const w = makeWorld();
    w.store.seed(M, { ...ids, ...worker });
    const set = w.run((_t, deps) =>
      setAllocation(admin, PERSON, UNIT_PATH, WEEK, 100, 'correction', deps),
    );
    expect(await codeOf(set)).toBe('MEMBERSHIP_INVALID');
    expect(await codeOf(w.run((tx) => allocationFor(tx, PERSON, 'u1', WEEK)))).toBe(
      'MEMBERSHIP_INVALID',
    );
    const unit = w.run((_t, deps) => readUnitHours(admin, UNIT_PATH, WEEK, deps));
    expect(await codeOf(unit)).toBe('MEMBERSHIP_INVALID');
  }
});

it('[R-HRS-051] a membership record that is not an object is refused', async () => {
  const w = makeWorld();
  w.store.seed(M, 'junk' as never);
  expect(await codeOf(w.run((tx) => allocationFor(tx, PERSON, 'u1', WEEK)))).toBe(
    'MEMBERSHIP_INVALID',
  );
  w.store.seed(M, null as never);
  expect(await codeOf(w.run((tx) => allocationFor(tx, PERSON, 'u1', WEEK)))).toBe(
    'MEMBERSHIP_INVALID',
  );
});
