import { expect, it } from 'vitest';
import { findMembershipPaths } from './membership-writes';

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

it('ignores tests, fakes, other engines and binary files', () => {
  const text = 'tx.set(`${u}/memberships/${p}`, {});';
  expect(check(text, 'engines/import/commit.test.ts')).toEqual([]);
  expect(check(text, 'engines/import/testing.fakes.ts')).toEqual([]);
  expect(check(text, 'engines/identity/people.ts')).toEqual([]);
  expect(check(null)).toEqual([]);
});
