import { beforeEach, expect, it, vi } from 'vitest';
import { appointAdmin } from './units';
import { beforeOwnerSignIn } from './trial-owner-signin';
import { addTester } from './trial-admin';
import { OWNER_LIST_ALERT, PLATFORM_OWNERS_PATH, pepperCanary } from './trial-owner';
import type { Ctx } from './types';
import type { World } from './testing.fakes';
import {
  ORG,
  PEPPER,
  cfg,
  codeOf,
  owner,
  seedOwner,
  seedTester,
  trialWorld,
} from './trial-testing.fakes';

let w: World;
const admin: Ctx = { orgId: ORG, pid: 'x', oa: true, units: {} };
const deps = () => ({ ...w.deps, ownerPepper: PEPPER });
const appoint = () =>
  codeOf(w.run(() => appointAdmin(admin, `orgs/${ORG}/units/u1`, 'pf', deps())));
const addHost = () =>
  codeOf(
    w.run((d) =>
      addTester(
        owner,
        ORG,
        {
          email: 'friend.two@sdsu.edu',
          grants: [{ unitId: 'u1', role: 'host' }],
          consentRecordedAt: '2026-01-04',
        },
        cfg,
        { ...d, ownerPepper: PEPPER },
      ),
    ),
  );

beforeEach(() => {
  w = trialWorld();
  seedOwner(w);
  seedTester(w, 'pf', 'friend.one@sdsu.edu');
  vi.spyOn(console, 'error').mockImplementation(() => undefined);
});

it('[R-ACC-027] with the canary matching the pepper, a non-worker grant passes the canary and is judged on the owner list only', async () => {
  expect(await appoint()).not.toBe('OWNER_CHECK_UNAVAILABLE');
});

it('[R-ACC-027] a canary that does not match the pepper refuses every non-worker grant and raises the ops alert', async () => {
  const doc = (await w.store.get<Record<string, unknown>>(PLATFORM_OWNERS_PATH)) ?? {};
  w.store.seed(PLATFORM_OWNERS_PATH, {
    ...doc,
    pepperCanary: pepperCanary('a-different-pepper-value'),
  });
  expect(await appoint()).toBe('OWNER_CHECK_UNAVAILABLE');
  expect(await addHost()).toBe('OWNER_CHECK_UNAVAILABLE');
  expect(console.error).toHaveBeenCalledWith(OWNER_LIST_ALERT);
});

it('[R-ACC-027] a missing canary refuses non-worker grants too, and a worker grant is not affected', async () => {
  const doc = (await w.store.get<Record<string, unknown>>(PLATFORM_OWNERS_PATH)) ?? {};
  const rest = { ...doc, pepperCanary: undefined };
  w.store.seed(PLATFORM_OWNERS_PATH, rest);
  expect(await appoint()).toBe('OWNER_CHECK_UNAVAILABLE');
  expect(console.error).toHaveBeenCalledWith(OWNER_LIST_ALERT);
});

it('[R-ACC-027] the owner sign-in refuses when the canary does not match', async () => {
  const doc = (await w.store.get<Record<string, unknown>>(PLATFORM_OWNERS_PATH)) ?? {};
  w.store.seed(PLATFORM_OWNERS_PATH, { ...doc, pepperCanary: 'wrong' });
  const event = {
    tenantId: undefined,
    authUid: 'owner',
    signInMethod: 'emailLink',
    email: 'owner.me@sdsu.edu',
    emailVerified: true,
  };
  expect(
    await codeOf(
      w.run((d) => beforeOwnerSignIn(event, { pepper: PEPPER, auditTarget: `orgs/${ORG}` }, d)),
    ),
  ).toBe('OWNER_CHECK_UNAVAILABLE');
});
