import { beforeEach, expect, it } from 'vitest';
import type { MemoryRuntime } from './memory-runtime.fakes';
import { auditsOf, codeOf, trialRuntime, cfg } from './trial-handlers.fakes';
import { importsStart, importsUploadUrl, type ImportRuntimes } from './import-handlers';
import { unitsCreate } from './identity-handlers';
import {
  trialAcknowledge,
  trialAdminAdd,
  trialAdminGateDate,
  trialAdminRemove,
} from './trial-handlers';
import { UNIT, T, AT } from './trial-handlers.fakes';

let rt: MemoryRuntime;
const audits = (action: string) => auditsOf(rt, action);

beforeEach(() => {
  rt = trialRuntime();
});
it('[R-IMP-030] every import callable is refused for a unit admin of a trial org, and nothing is written', async () => {
  const imports = rt as unknown as ImportRuntimes;
  const run = { identity: rt, imports: imports as never } as ImportRuntimes;
  const before = rt.docs.size;
  expect(
    await codeOf(importsStart('tCoord', { unitPath: UNIT, kind: 'roster', fileRef: 'x' }, run)),
  ).toBe('permission-denied:NOT_AUTHORIZED');
  expect(await codeOf(importsUploadUrl('tCoord', { unitPath: UNIT, format: 'csv' }, run))).toBe(
    'permission-denied:NOT_AUTHORIZED',
  );
  expect(rt.docs.size).toBe(before);
});

it('[R-ACC-020] a trial person who has not agreed is refused by an ordinary callable until trial.acknowledge, which writes one audit entry', async () => {
  rt.tokens.set('tFreshAdmin', {
    uid: 'uid-fresh',
    authTime: AT / 1000 - 60,
    orgId: 'orgT',
    pid: 'fresh',
    tenantId: 'sdsu-trial',
  });
  expect(await codeOf(unitsCreate('tFresh', { name: 'X' }, rt))).toBe(
    'permission-denied:TRIAL_NOTICE_REQUIRED',
  );
  expect(await trialAcknowledge('tFresh', { textVersion: 'trial-v1' }, rt)).toEqual({
    version: 'trial-v1',
  });
  await trialAcknowledge('tFresh', { textVersion: 'trial-v1' }, rt);
  expect(audits('trial.acknowledge')).toHaveLength(1);
  expect(await codeOf(unitsCreate('tFresh', { name: 'X' }, rt))).toBe(
    'permission-denied:NOT_AUTHORIZED',
  );
  expect(await codeOf(trialAcknowledge('tFresh', { textVersion: 'trial-v0' }, rt))).toBe(
    'invalid-argument:INVALID_INPUT',
  );
  expect(await codeOf(trialAcknowledge('tFresh', { textVersion: 'trial-v1', extra: 1 }, rt))).toBe(
    'invalid-argument:INVALID_INPUT',
  );
});

const add = (
  tok: string,
  email = 'friend@sdsu.edu',
  grants: unknown = [{ unitId: 'u1', role: 'worker' }],
) => trialAdminAdd(tok, { email, grants, consentRecordedAt: '2026-01-04' }, rt, cfg);

it('[R-ACC-021] the owner adds a tester and the entry is audited; an org admin, a tester and a stale second factor are refused', async () => {
  expect((await add('tOwner')).existing).toBe(false);
  expect(audits('trialAdmin.add')).toHaveLength(1);
  for (const tok of ['tA', 'tCoord', 'tProf', 'tOwnerOld', 'tOwnerTotp', 'nope'])
    expect(await codeOf(add(tok, 'other@sdsu.edu'))).toBe('permission-denied:NOT_AUTHORIZED');
  expect(audits('trialAdmin.add')).toHaveLength(1);
});

it('[R-ACC-021] the owner own address cannot be host or unit admin: the call fails with OWNER_ONLY_WORKER and the refusal is audited', async () => {
  for (const role of ['host', 'unit_admin']) {
    expect(await codeOf(add('tOwner', 'owner.me@sdsu.edu', [{ unitId: 'u1', role }]))).toBe(
      'permission-denied:OWNER_ONLY_WORKER',
    );
  }
  expect(audits('trialAdmin.refuseOwnerRole')).toHaveLength(2);
  expect((await add('tOwner', 'owner.me@sdsu.edu')).existing).toBe(false);
});

it('[R-ACC-021] remove and gate-date are owner only, and both are audited', async () => {
  await add('tOwner');
  expect(
    await codeOf(trialAdminRemove('tCoord', { email: 'friend@sdsu.edu', erase: true }, rt, cfg)),
  ).toBe('permission-denied:NOT_AUTHORIZED');
  expect(
    await trialAdminRemove('tOwner', { email: 'friend@sdsu.edu', erase: true }, rt, cfg),
  ).toEqual({ removed: true });
  expect(
    await trialAdminGateDate('tOwner', { item: 'chairNotifiedAt', date: '2026-01-03' }, rt),
  ).toEqual({ item: 'chairNotifiedAt' });
  expect(audits('trialAdmin.remove')).toHaveLength(1);
  expect(audits('trialAdmin.gateDate')).toHaveLength(1);
  expect(
    await codeOf(trialAdminGateDate('tCoord', { item: 'chairNotifiedAt', date: '2026-01-03' }, rt)),
  ).toBe('permission-denied:NOT_AUTHORIZED');
});

it('[R-ACC-021] tester admin refuses an org that is not a trial org', async () => {
  rt.put(T, { ...(rt.docs.get(T) as object), kind: 'standard' });
  expect(await codeOf(add('tOwner'))).toBe('permission-denied:NOT_TRIAL_ORG');
});

it('[R-ACC-038] a records-only session cannot acknowledge the notice (a person-level write)', async () => {
  const path = 'orgs/orgT/units/u1/memberships/fresh';
  const m = rt.docs.get(path) as { workerAccess: object };
  rt.put(path, {
    ...m,
    workerAccess: {
      ...m.workerAccess,
      startsAt: '2025-06-01T00:00:00.000Z',
      endsAt: '2026-01-01T00:00:00.000Z',
    },
  });
  expect(await codeOf(trialAcknowledge('tFresh', { textVersion: 'trial-v1' }, rt))).toBe(
    'permission-denied:NOT_AUTHORIZED',
  );
});
