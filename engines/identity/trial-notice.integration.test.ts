import { beforeEach, expect, it } from 'vitest';
import { resolveSessionChecked } from './session';
import { acknowledgeTrialNotice, TRIAL_NOTICE_VERSION } from './trial-notice';
import type { World } from './testing.fakes';
import { ORG, codeOf, seedTester, trialOrgDoc, trialWorld } from './trial-testing.fakes';

let w: World;
import { AUTH_TIME, T0 } from './testing.fakes';

beforeEach(() => {
  w = trialWorld();
});

const tokenFor = (uid: string) => {
  w.auth.issue('tok', {
    uid,
    authTime: AUTH_TIME,
    orgId: ORG,
    pid: 'p1',
    tenantId: 'sdsu-trial',
  });
  return 'tok';
};
beforeEach(() => {
  seedTester(w, 'p1', 'friend.one@sdsu.edu');
  w.store.seed(`orgs/${ORG}/people/p1`, {
    ...(w.store.docs.get(`orgs/${ORG}/people/p1`) as object),
    authUid: 'uid-1',
  });
});

it('[R-ACC-020] every callable that resolves a session is refused with TRIAL_NOTICE_REQUIRED until the current notice version is acknowledged', async () => {
  expect(await codeOf(w.run((d) => resolveSessionChecked(tokenFor('uid-1'), d)))).toBe(
    'TRIAL_NOTICE_REQUIRED',
  );
  const ctx = await w.run((d) =>
    resolveSessionChecked(tokenFor('uid-1'), d, { skipTrialNotice: true }),
  );
  await w.run((d) => acknowledgeTrialNotice(ctx, TRIAL_NOTICE_VERSION, d));
  expect(await codeOf(w.run((d) => resolveSessionChecked(tokenFor('uid-1'), d)))).toBe('OK');
});

it('[R-ACC-020] a new notice version asks again', async () => {
  const ack = { version: 'trial-v0', at: T0 };
  w.store.seed(`orgs/${ORG}/people/p1`, {
    ...(w.store.docs.get(`orgs/${ORG}/people/p1`) as object),
    trialNoticeAck: ack,
  });
  expect(await codeOf(w.run((d) => resolveSessionChecked(tokenFor('uid-1'), d)))).toBe(
    'TRIAL_NOTICE_REQUIRED',
  );
});

it('[R-ACC-020] acknowledging twice writes one audit entry, and a wrong version is refused', async () => {
  const ctx = await w.run((d) =>
    resolveSessionChecked(tokenFor('uid-1'), d, { skipTrialNotice: true }),
  );
  const first = await w.run((d) => acknowledgeTrialNotice(ctx, TRIAL_NOTICE_VERSION, d));
  const second = await w.run((d) => acknowledgeTrialNotice(ctx, TRIAL_NOTICE_VERSION, d));
  expect([first.audit.length, second.audit.length]).toEqual([1, 0]);
  expect(first.audit[0]).toMatchObject({
    action: 'trial.acknowledge',
    after: { version: 'trial-v1' },
  });
  expect(await codeOf(w.run((d) => acknowledgeTrialNotice(ctx, 'trial-v0', d)))).toBe(
    'INVALID_INPUT',
  );
});

it('[R-ACC-020] after trialEndsAt the session is refused even when the notice was agreed', async () => {
  const ctx = await w.run((d) =>
    resolveSessionChecked(tokenFor('uid-1'), d, { skipTrialNotice: true }),
  );
  await w.run((d) => acknowledgeTrialNotice(ctx, TRIAL_NOTICE_VERSION, d));
  w.store.seed(`orgs/${ORG}`, trialOrgDoc({ trialEndsAt: new Date(Date.parse(T0)) }));
  expect(await codeOf(w.run((d) => resolveSessionChecked(tokenFor('uid-1'), d)))).toBe(
    'NOT_AUTHORIZED',
  );
});
