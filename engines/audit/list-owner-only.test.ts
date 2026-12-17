import { expect, it } from 'vitest';
import { list, unwrapList } from './index';
import { makeHarness, orgAdmin, rec, unitAdmin } from './testing.fakes';

const yes = rec('a1', {
  action: 'enrolment.confirmed',
  target: 'orgs/orgA/people/w1/enrolmentConfirmations/off1__t1',
  unitId: 'u1',
  before: { a: 1 },
  after: { offeringId: 'off1', termId: 't1' },
  subjectIds: ['w1'],
  categories: ['enrolmentConfirmation'],
});
const other = rec('a2', { after: { x: 1 } });

it('[R-API-020] an org admin’s list keeps who, what and when of a confirmation, never its target or values', async () => {
  const h = makeHarness([yes, other]);
  const items = unwrapList(await list(orgAdmin, {}, h.deps)).items;
  const got = items.find((i) => i.id === 'a1');
  expect(got).toMatchObject({ action: 'enrolment.confirmed', actorId: yes.actorId, at: yes.at });
  expect(got?.target).toBe('');
  expect(got).not.toHaveProperty('after');
  expect(got).not.toHaveProperty('before');
  expect(JSON.stringify(got)).not.toContain('off1');
});

it('[R-API-020] a unit admin’s list is redacted the same way, and other entries are untouched', async () => {
  const h = makeHarness([yes, other]);
  const items = unwrapList(await list(unitAdmin, { unitId: 'u1' }, h.deps)).items;
  expect(items.find((i) => i.id === 'a1')?.target).toBe('');
  expect(items.find((i) => i.id === 'a2')).toMatchObject({ after: { x: 1 } });
});

it('[R-API-020] keeps a reason and subjects when the entry has them, and adds none when it has none', async () => {
  const h = makeHarness([
    { ...yes, reason: 'x' },
    { ...rec('a3', { categories: ['enrolmentConfirmation'], unitId: 'u1' }) },
  ]);
  const items = unwrapList(await list(orgAdmin, {}, h.deps)).items;
  expect(items.find((i) => i.id === 'a1')).toMatchObject({ reason: 'x', subjectIds: ['w1'] });
  const bare = items.find((i) => i.id === 'a3');
  expect(bare).not.toHaveProperty('reason');
  expect(bare).not.toHaveProperty('subjectIds');
});
