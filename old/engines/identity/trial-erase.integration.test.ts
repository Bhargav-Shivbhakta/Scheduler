import { beforeEach, expect, it } from 'vitest';
import { eraseTester, erasePending } from './trial-erase';
import { removeTester } from './trial-remove';
import type { World } from './testing.fakes';
import { emailHmac } from './trial-email';
import { ORG, PEPPER, cfg, owner, seedTester, trialWorld } from './trial-testing.fakes';

let w: World;
const EMAIL = 'leaver@sdsu.edu';

beforeEach(async () => {
  w = trialWorld();
  seedTester(w, 'p1', EMAIL, ['worker']);
  seedTester(w, 'p2', 'stays@sdsu.edu', ['worker']);
  await w.run((d) => removeTester(owner, ORG, { email: EMAIL, erase: true }, cfg, d));
});

it('[R-ACC-022] erasing a removed tester deletes person, email index, allow entry, memberships and the erase record, keeping counts only', async () => {
  expect(await w.run((d) => erasePending(ORG, d))).toEqual(['p1']);
  const out = await w.run((d) => eraseTester(ORG, 'p1', d));
  expect(out?.counts).toEqual({ people: 1, memberships: 1, index: 2 });
  for (const gone of [
    'people/p1',
    `emailIndex/${emailHmac(PEPPER, EMAIL)}`,
    'trialErase/p1',
    'units/u1/memberships/p1',
  ])
    expect([...w.store.docs.keys()].some((k) => k === `orgs/${ORG}/${gone}`)).toBe(false);
  expect(await w.run((d) => erasePending(ORG, d))).toEqual([]);
  const record = JSON.stringify(w.store.docs.get(`orgs/${ORG}/trialDestruction/p1`));
  expect(record).not.toContain('leaver');
  expect(record).not.toContain('sdsu.edu');
});

it('[R-ACC-022] erasing leaves other testers untouched and repeating it changes nothing', async () => {
  await w.run((d) => eraseTester(ORG, 'p1', d));
  expect(w.store.docs.has(`orgs/${ORG}/people/p2`)).toBe(true);
  expect(await w.run((d) => eraseTester(ORG, 'p1', d))).toBeUndefined();
  expect(w.store.docs.has(`orgs/${ORG}/people/p2`)).toBe(true);
});
