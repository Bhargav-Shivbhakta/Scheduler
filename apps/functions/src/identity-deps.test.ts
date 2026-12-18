import { beforeEach, expect, it } from 'vitest';
import { UNBOUND, withOwnerPepper } from './pepper-bound';
import { appointAdmin, emailHmac, pepperCanary } from '@scheduler/engine-identity';
import { identityDepsOf } from './identity-deps';
import { MemoryRuntime, seedRuntime } from './memory-runtime.fakes';
import { PEPPER, codeOf } from './trial-handlers.fakes';

let rt: MemoryRuntime;
const ctx = { orgId: 'orgA', pid: 'adminA', oa: true, units: {} };
const appoint = (pid: string) =>
  rt.transact((deps) => appointAdmin(ctx, 'orgs/orgA/units/u1', pid, deps));

beforeEach(() => {
  rt = new MemoryRuntime();
  seedRuntime(rt);
  rt.put('orgs/orgA/people/po', {
    emailLower: 'owner.me@sdsu.edu',
    status: 'active',
    displayName: 'x',
  });
  rt.put('system/platformOwners', {
    uids: [],
    testerEmailHmacs: [emailHmac(PEPPER, 'owner.me@sdsu.edu')],
    pepperCanary: pepperCanary(PEPPER),
  });
});

it('[R-ACC-023] every wiring takes the owner pepper from TRIAL_LINK_PEPPER through the one function', () => {
  const parts = { tx: {} as never, auth: {} as never, afterCommit: () => undefined };
  const { bound } = withOwnerPepper({});
  expect(identityDepsOf(parts, bound, { TRIAL_LINK_PEPPER: PEPPER }).ownerPepper).toBe(PEPPER);
  expect(identityDepsOf(parts, bound, {}).ownerPepper).toBeUndefined();
  // A function that did not bind the secret never gets it, even when the environment has it.
  expect(identityDepsOf(parts, UNBOUND, { TRIAL_LINK_PEPPER: PEPPER }).ownerPepper).toBeUndefined();
});

it('[R-ACC-023] with the owner list set and the pepper wired, an ordinary person can be made unit admin and the owner address cannot', async () => {
  rt.env = { TRIAL_LINK_PEPPER: PEPPER };
  expect(await codeOf(appoint('workerA'))).toBe('ok');
  expect(await codeOf(appoint('po'))).toBe('permission-denied:OWNER_ONLY_WORKER');
});

it('[R-ACC-023] without the pepper the check fails closed for everyone (the case a wiring that forgot it would hit)', async () => {
  rt.env = {};
  expect(await codeOf(appoint('workerA'))).toBe('permission-denied:OWNER_CHECK_UNAVAILABLE');
});
