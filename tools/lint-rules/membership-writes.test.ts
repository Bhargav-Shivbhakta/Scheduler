import { expect, it } from 'vitest';
import {
  findMembershipHelperWrites,
  findMembershipPaths,
  READ_ONLY_PATH_FILES,
} from './membership-writes';

const check = (text: string | null, path = 'engines/import/commit.ts') =>
  findMembershipPaths({ path, text });

it('flags a membership path built inside the Import engine, with its line', () => {
  const hits = check('ok\nconst p = `${unit}/memberships/${pid}`;\ntx.set(p, {});');
  expect(hits.map((h) => h.line)).toEqual([2]);
  expect(check("tx.get('orgs/o/units/u/memberships/p')")).toHaveLength(1);
});

it('allows reads through listMemberships and the word on its own', () => {
  expect(check('const m = await tx.listMemberships(org, pid);')).toEqual([]);
  expect(check('// memberships are per unit')).toEqual([]);
});

it('ignores tests, fakes, Identity itself, the apps layer and binary files', () => {
  const text = 'tx.set(`${u}/memberships/${p}`, {});';
  expect(check(text, 'engines/import/commit.test.ts')).toEqual([]);
  expect(check(text, 'engines/import/testing.fakes.ts')).toEqual([]);
  expect(check(text, 'engines/identity/people.ts')).toEqual([]);
  expect(check(text, 'apps/functions/src/x.ts')).toEqual([]);
  expect(check(null)).toEqual([]);
});

it('covers every engine except Identity, so no other engine can write a membership', () => {
  const text = 'tx.set(`${u}/memberships/${p}`, {});';
  for (const engine of ['booking', 'hours', 'calendar', 'rules', 'audit'])
    expect(check(text, `engines/${engine}/slot.ts`), engine).toHaveLength(1);
});

it('allows only the named read-only path helpers', () => {
  const text = 'const p = `${u}/memberships/${id}`;';
  for (const file of READ_ONLY_PATH_FILES) expect(check(text, file), file).toEqual([]);
  expect(check(text, 'engines/booking/paths-more.ts')).toHaveLength(1);
  expect([...READ_ONLY_PATH_FILES].sort()).toEqual([
    'engines/attendance/decider.ts',
    'engines/booking/paths.ts',
    'engines/hours/paths.ts',
    'engines/hours/reads.ts',
    'engines/reporting/org-totals.ts',
    'engines/reporting/testing.reports.seed.ts',
    'engines/reporting/unit-reports.ts',
  ]);
});

const helper = (text: string | null, path = 'engines/booking/load.ts') =>
  findMembershipHelperWrites({ path, text });

it('[R-ACC-017] a membership path from a read-only helper reaching a write call is flagged, directly or by variable', () => {
  expect(helper('tx.set(membershipPathOf(o, u, p), {});')).toHaveLength(1);
  expect(helper('await tx.delete(\n  membershipPathOf(o, u, p),\n);')).toHaveLength(1);
  expect(helper('const path = membershipPathOf(o, u, p);\ntx.update(path, {});')[0]?.line).toBe(2);
  expect(
    helper('const path: string = membershipPathOf(o, u, p);\ntx.create( path , {});'),
  ).toHaveLength(1);
});
it('[R-ACC-017] reads through the helper, tests and Identity are fine', () => {
  expect(helper('const m = await tx.get(membershipPathOf(o, u, p));')).toEqual([]);
  expect(helper('const path = membershipPathOf(o, u, p);\nawait tx.get(path);')).toEqual([]);
  expect(helper('tx.set(membershipPathOf(o, u, p), {});', 'engines/booking/load.test.ts')).toEqual(
    [],
  );
  expect(helper('tx.set(membershipPathOf(o, u, p), {});', 'engines/identity/x.ts')).toEqual([]);
  expect(helper(null)).toEqual([]);
});
