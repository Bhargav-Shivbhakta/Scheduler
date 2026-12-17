import { beforeEach, expect, it } from 'vitest';
import { setGradingDefault } from './grading-default';
import { makeWorld, seedWorld } from './testing.fakes';
import type { World } from './testing.fakes';
import type { Ctx } from './types';

let w: World;
const U1 = 'orgs/orgA/units/u1';
const admin: Ctx = { orgId: 'orgA', pid: 'pu1', oa: false, units: { u1: ['unit_admin'] } };
const codeOf = async (p: Promise<unknown>): Promise<string> =>
  p.then(
    () => 'OK',
    (e: { code?: string }) => e.code ?? 'UNTYPED',
  );

beforeEach(() => {
  w = makeWorld();
  seedWorld(w);
});

it('sets the default, audits before and after, and writes nothing when it is unchanged', async () => {
  const first = await w.run((d) => setGradingDefault(admin, U1, 'pw1', 300, d));
  expect(first.value).toEqual({ before: null, changed: true });
  expect(first.audit[0]).toMatchObject({
    action: 'membership.gradingDefault',
    before: { defaultGradingMinutesPerWeek: null },
    after: { defaultGradingMinutesPerWeek: 300 },
  });
  expect(await w.store.get(`${U1}/memberships/pw1`)).toMatchObject({
    defaultGradingMinutesPerWeek: 300,
    roles: ['worker'],
    active: true,
  });
  const again = await w.run((d) => setGradingDefault(admin, U1, 'pw1', 300, d));
  expect(again).toMatchObject({ value: { before: 300, changed: false }, audit: [] });
  const next = await w.run((d) => setGradingDefault(admin, U1, 'pw1', 0, d));
  expect(next.value).toEqual({ before: 300, changed: true });
});

it('rejects fractions, negatives, more than a week, bad IDs and people outside the unit', async () => {
  const call = (pid: unknown, m: unknown) => w.run((d) => setGradingDefault(admin, U1, pid, m, d));
  for (const m of [1.5, -1, 10_081, '60', undefined])
    expect(await codeOf(call('pw1', m))).toBe('INVALID_INPUT');
  expect(await codeOf(call('../x', 60))).toBe('INVALID_INPUT');
  expect(await codeOf(call('nobody', 60))).toBe('INVALID_INPUT');
});

it('needs a unit admin of that unit', async () => {
  const host: Ctx = { ...admin, units: { u1: ['host'] } };
  expect(await codeOf(w.run((d) => setGradingDefault(host, U1, 'pw1', 60, d)))).toBe(
    'NOT_AUTHORIZED',
  );
});
