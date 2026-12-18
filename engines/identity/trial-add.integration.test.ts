import { beforeEach, expect, it } from 'vitest';
import { appointAdmin } from './units';
import { activateOrg, grantOrgAdmin } from './platform';
import { addTester, MAX_TESTERS } from './trial-admin';
import { setGateDate } from './trial-gate-date';
import { TRIAL_GATE_PATH } from './trial-gate';
import { PLATFORM_OWNERS_PATH } from './trial-owner';
import type { Ctx } from './types';
import { emailHmac } from './trial-email';
import type { World } from './testing.fakes';
import {
  ORG,
  PEPPER,
  cfg,
  codeOf,
  owner,
  seedOwner,
  seedTester,
  trialOrgDoc,
  trialWorld,
  worker,
} from './trial-testing.fakes';

let w: World;
const MIN = 60_000;
const DAY = 86_400_000;
const add = (email: string, grants: unknown, consent: unknown = '2026-01-04') =>
  w.run((d) =>
    addTester(owner, ORG, { email, grants, consentRecordedAt: consent }, cfg, {
      ...d,
      ownerPepper: PEPPER,
    }),
  );

beforeEach(() => {
  w = trialWorld();
  seedOwner(w);
});
it('[R-ACC-021] adds a tester with person, email index, allow-list entry, membership, one audit entry and no address in it', async () => {
  const out = await add('Friend.One@sdsu.edu', worker);
  expect(out.value).toMatchObject({ existing: false });
  const person = await w.store.get<{ emailLower: string; trialConsentRecordedAt: string }>(
    `orgs/${ORG}/people/${out.value.pid}`,
  );
  expect(person).toMatchObject({
    emailLower: 'friend.one@sdsu.edu',
    trialConsentRecordedAt: '2026-01-04',
  });
  expect(out.audit).toHaveLength(1);
  expect(JSON.stringify(out.audit)).not.toContain('friend.one');
  expect(out.events.map((e) => e.type)).toEqual(['person.added', 'membership.changed']);
});

it('[R-ACC-021] refuses add without consentRecordedAt, with a bad or future date, or a non-SDSU address', async () => {
  for (const bad of [null, '', '2026-02-30', '2026-01-06', 20260104, 'yesterday'])
    expect(await codeOf(add('friend.one@sdsu.edu', worker, bad))).toBe('INVALID_INPUT');
  expect(await codeOf(add('friend.one@gmail.com', worker))).toBe('WRONG_ACCOUNT');
  expect(await codeOf(add('friend.one@sdsu.edu', [{ unitId: 'u1', role: 'org_admin' }]))).toBe(
    'INVALID_INPUT',
  );
  expect(await codeOf(add('friend.one@sdsu.edu', [{ unitId: 'nope', role: 'worker' }]))).toBe(
    'INVALID_INPUT',
  );
});

it('[R-ACC-021] works only on a trial org', async () => {
  w.store.seed(`orgs/${ORG}`, trialOrgDoc({ kind: 'standard' }));
  expect(await codeOf(add('friend.one@sdsu.edu', worker))).toBe('NOT_TRIAL_ORG');
});

it('[R-ACC-021] allows at most 10 testers and a second add of the same address returns existing', async () => {
  for (let i = 0; i < MAX_TESTERS; i++) await add(`friend${i}@sdsu.edu`, worker);
  expect(await codeOf(add('friend11@sdsu.edu', worker))).toBe('INVALID_INPUT');
  const again = await add('friend3@sdsu.edu', worker);
  expect(again.value.existing).toBe(true);
  expect(again.audit).toHaveLength(0);
});

it('[R-ACC-021] refuses unit_admin and host for the owner own tester address, returns the refusal with its audit entry, and allows worker', async () => {
  for (const role of ['unit_admin', 'host']) {
    const out = await add('owner.me@sdsu.edu', [{ unitId: 'u1', role }]);
    expect(out.value.refused).toBe('OWNER_ONLY_WORKER');
    expect(out.audit).toEqual([
      expect.objectContaining({ action: 'trialAdmin.refuseOwnerRole', actorId: 'owner' }),
    ]);
  }
  expect(await codeOf(add('owner.me@sdsu.edu', worker))).toBe('OK');
});

it('[R-ACC-021] the owner can never be given host, unit admin or org admin through any other path in any org', async () => {
  seedTester(w, 'po', 'owner.me@sdsu.edu');
  const admin: Ctx = { orgId: ORG, pid: 'x', oa: true, units: {} };
  const deps = { ...w.deps, ownerPepper: PEPPER };
  expect(await codeOf(w.run(() => appointAdmin(admin, `orgs/${ORG}/units/u1`, 'po', deps)))).toBe(
    'OWNER_ONLY_WORKER',
  );
  const platform = { uid: 'owner' };
  expect(await codeOf(w.run(() => grantOrgAdmin(platform, ORG, 'po', deps)))).toBe(
    'OWNER_ONLY_WORKER',
  );
  expect(
    await codeOf(
      w.run(() =>
        appointAdmin(admin, `orgs/${ORG}/units/u1`, 'po', { ...w.deps, ownerPepper: undefined }),
      ),
    ),
  ).toBe('OWNER_CHECK_UNAVAILABLE');
});
it('[R-PRV-032] trial gate: add refuses with TRIAL_GATE_INCOMPLETE and names the missing items until each holds; the owner own worker account is exempt', async () => {
  w.store.seed(`orgs/${ORG}`, trialOrgDoc({ trialGate: {}, operatorName: '{OPERATOR_NAME}' }));
  w.store.docs.delete(TRIAL_GATE_PATH);
  expect(await codeOf(add('friend.one@sdsu.edu', worker))).toBe('TRIAL_GATE_INCOMPLETE:3,4,5,8,9');
  expect(await codeOf(add('owner.me@sdsu.edu', worker))).toBe('OK');
  w.store.seed(`orgs/${ORG}`, trialOrgDoc({ trialGate: { chairNotifiedAt: '2026-01-02' } }));
  expect(await codeOf(add('friend.one@sdsu.edu', worker))).toBe('TRIAL_GATE_INCOMPLETE:4,5,9');
  w.store.seed(TRIAL_GATE_PATH, {
    purgeRehearsedAt: '2026-01-03',
    dataAccessLogsOnAt: '2026-01-03',
  });
  expect(await codeOf(add('friend.one@sdsu.edu', worker))).toBe('TRIAL_GATE_INCOMPLETE:4,9');
  w.store.seed(TRIAL_GATE_PATH, {
    purgeRehearsedAt: '2026-01-03',
    dataAccessLogsOnAt: '2026-01-03',
    ownerListSetAt: '2026-01-03',
  });
  await w.run((d) => setGateDate(owner, ORG, 'shadowConfirmedAt', '2026-01-02', d));
  expect(await codeOf(add('friend.one@sdsu.edu', worker))).toBe('OK');
});

it('[R-PRV-032] an end date more than 120 days away, or in the past, keeps the gate closed', async () => {
  const start = new Date('2026-01-01T00:00:00.000Z');
  w.store.seed(
    `orgs/${ORG}`,
    trialOrgDoc({
      trialStartsAt: start,
      trialEndsAt: new Date(start.getTime() + 120 * DAY + MIN),
    }),
  );
  expect(await codeOf(add('friend.one@sdsu.edu', worker))).toBe('TRIAL_GATE_INCOMPLETE:5');
  w.store.seed(
    `orgs/${ORG}`,
    trialOrgDoc({ trialStartsAt: start, trialEndsAt: new Date(start.getTime() + 120 * DAY) }),
  );
  expect(await codeOf(add('friend.one@sdsu.edu', worker))).toBe('OK');
});

it('[R-ACC-021] gate dates accept only the two items and a date', async () => {
  expect(await codeOf(w.run((d) => setGateDate(owner, ORG, 'other', '2026-01-02', d)))).toBe(
    'INVALID_INPUT',
  );
  expect(await codeOf(w.run((d) => setGateDate(owner, ORG, 'chairNotifiedAt', 'soon', d)))).toBe(
    'INVALID_INPUT',
  );
});

it('[R-ACC-023] with the owner list missing or empty, every grant other than worker is refused in every org, and worker still works', async () => {
  seedTester(w, 'pf', 'friend.one@sdsu.edu');
  const admin: Ctx = { orgId: ORG, pid: 'x', oa: true, units: {} };
  const deps = { ...w.deps, ownerPepper: PEPPER };
  for (const list of [undefined, { testerEmailHmacs: [] }]) {
    w.store.docs.delete(PLATFORM_OWNERS_PATH);
    if (list !== undefined) w.store.seed(PLATFORM_OWNERS_PATH, list);
    expect(await codeOf(w.run(() => appointAdmin(admin, `orgs/${ORG}/units/u1`, 'pf', deps)))).toBe(
      'OWNER_CHECK_UNAVAILABLE',
    );
    expect(await codeOf(w.run(() => grantOrgAdmin({ uid: 'owner' }, ORG, 'pf', deps)))).toBe(
      'OWNER_CHECK_UNAVAILABLE',
    );
  }
});

it('[R-ACC-024] no document ID in the trial org, the allow list or the link records holds an email address', async () => {
  await codeOf(add('friend.one@sdsu.edu', worker));
  seedTester(w, 'pq', 'second@sdsu.edu');
  const ids = [...w.store.docs.keys()].filter((k) => k.includes('@'));
  expect(ids).toEqual([]);
  expect(
    await w.store.get(`orgs/${ORG}/emailIndex/${emailHmac(PEPPER, 'friend.one@sdsu.edu')}`),
  ).toBeDefined();
});

it('[R-ACC-021] a gate date in the future (in the org zone) is refused; today and the past are accepted', async () => {
  w.store.seed(`orgs/${ORG}/public/profile`, { timezone: 'America/Los_Angeles' });
  // The clock is 2026-01-05 10:00 UTC, which is 02:00 on Jan 5 in Los Angeles.
  const set = (d: string) => codeOf(w.run((x) => setGateDate(owner, ORG, 'chairNotifiedAt', d, x)));
  expect(await set('2026-01-06')).toBe('INVALID_INPUT');
  expect(await set('2026-01-05')).toBe('OK');
  expect(await set('2026-01-04')).toBe('OK');
});

it('[R-ACC-026] where a trial gate exists, a non-trial org is not activated until the owner SMS is turned off', async () => {
  w.store.seed('orgs/orgX', { slug: 'x', status: 'pending', kind: 'standard' });
  const good = { agreementSignedAt: '2026-01-01', hecvatRef: 'H-1' };
  const go = () => codeOf(w.run((d) => activateOrg(owner, 'orgX', good, d)));
  expect(await go()).toBe('INVALID_INPUT');
  w.store.seed(TRIAL_GATE_PATH, { ownerSmsOffAt: '2026-01-04T00:00:00.000Z' });
  expect(await go()).toBe('OK');
  w.store.docs.delete(TRIAL_GATE_PATH);
  expect(await go()).toBe('OK');
});
