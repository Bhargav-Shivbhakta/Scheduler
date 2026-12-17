import { beforeEach, expect, it } from 'vitest';
import { lapsedInvites, removeTester } from './trial-remove';
import type { World } from './testing.fakes';
import { ORG, cfg, codeOf, owner, seedTester, trialWorld } from './trial-testing.fakes';

let w: World;
import { T0 } from './testing.fakes';

const MIN = 60_000;
const DAY = 86_400_000;

beforeEach(() => {
  w = trialWorld();
});
beforeEach(async () => {
  seedTester(w, 'p1', 'friend.one@sdsu.edu', ['worker']);
  w.store.seed(`orgs/${ORG}/people/p1`, {
    ...(w.store.docs.get(`orgs/${ORG}/people/p1`) as object),
    authUid: 'uid-1',
  });
});
const remove = (email: string, erase: unknown) =>
  w.run((d) => removeTester(owner, ORG, { email, erase }, cfg, d));

it('[R-ACC-021] [R-ACC-022] remove closes memberships with previousRoles, turns off sign-in, revokes tokens and queues the erase within 7 days', async () => {
  const out = await remove('friend.one@sdsu.edu', true);
  expect(out.value.removed).toBe(true);
  expect(
    out.events.map((e) => [e.type, (e.payload as { previousRoles?: unknown }).previousRoles]),
  ).toEqual([
    ['membership.changed', ['worker']],
    ['person.removed', undefined],
  ]);
  expect(w.auth.revokeCalls).toEqual(['uid-1']);
  expect(await w.store.get(`orgs/${ORG}/units/u1/memberships/p1`)).toMatchObject({
    active: false,
  });
  expect(await w.store.get(`orgs/${ORG}/trialErase/p1`)).toMatchObject({
    pid: 'p1',
    dueBy: new Date(Date.parse(T0) + 7 * DAY).toISOString(),
  });
  expect(await codeOf(remove('friend.one@sdsu.edu', true))).toBe('OK');
  expect((await remove('friend.one@sdsu.edu', true)).audit).toHaveLength(0);
});

it('[R-ACC-022] without erase no erase record is queued, and erase must be a boolean', async () => {
  await remove('friend.one@sdsu.edu', false);
  expect(await w.store.get(`orgs/${ORG}/trialErase/p1`)).toBeUndefined();
  expect(await codeOf(remove('friend.one@sdsu.edu', 'yes'))).toBe('INVALID_INPUT');
});

it('[R-ACC-022] an invite not agreed to is lapsed at exactly 14 days and not at 13 days 23 hours; an agreed one never lapses', async () => {
  const created = (ageMs: number) => new Date(Date.parse(T0) - ageMs).toISOString();
  const p = (extra: object) => ({
    ...(w.store.docs.get(`orgs/${ORG}/people/p1`) as object),
    ...extra,
  });
  w.store.seed(`orgs/${ORG}/people/p1`, p({ createdAt: created(14 * DAY - 60 * MIN) }));
  expect(await w.run((d) => lapsedInvites(ORG, d))).toEqual([]);
  w.store.seed(`orgs/${ORG}/people/p1`, p({ createdAt: created(14 * DAY) }));
  expect(await w.run((d) => lapsedInvites(ORG, d))).toEqual([{ email: 'friend.one@sdsu.edu' }]);
  w.store.seed(
    `orgs/${ORG}/people/p1`,
    p({ createdAt: created(30 * DAY), trialNoticeAck: { version: 'trial-v1', at: T0 } }),
  );
  expect(await w.run((d) => lapsedInvites(ORG, d))).toEqual([]);
});
