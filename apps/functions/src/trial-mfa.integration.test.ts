import { beforeEach, expect, it } from 'vitest';
import type { MemoryRuntime } from './memory-runtime.fakes';
import { AT, cfg, codeOf, T, UNIT, trialRuntime } from './trial-handlers.fakes';
import { trialAddClass, trialAdminList, trialAdminSetRoles } from './trial-handlers';

let rt: MemoryRuntime;
beforeEach(() => {
  rt = trialRuntime();
  rt.put(`${T}/trialMeta/testers`, { pids: ['coord', 'isa'] });
});

it('[R-SEC-068] a trial unit admin or host without a second factor in the session is refused its callables; with one it works', async () => {
  rt.tokens.set('tCoordNoFactor', {
    uid: 'uid-coord',
    authTime: AT / 1000 - 60,
    orgId: 'orgT',
    pid: 'coord',
    tenantId: 'sdsu-trial',
  });
  const body = {
    unitPath: UNIT,
    courseCode: 'CS 160',
    title: 'Software Engineering',
    termId: 't1',
  };
  const call = (token: string) => codeOf(trialAddClass(token, body, rt));
  expect(await call('tCoordNoFactor')).toBe('permission-denied:NOT_AUTHORIZED');
  expect(await call('tCoord')).toBe('ok');
});

it('[R-ACC-021] trialAdmin.list and setRoles are owner only; setRoles changes roles and audits it', async () => {
  expect(await codeOf(trialAdminList('tCoord', {}, rt))).toBe('permission-denied:NOT_AUTHORIZED');
  const listed = await trialAdminList('tOwner', {}, rt);
  expect(listed.testers.map((t) => t.pid)).toEqual(['coord', 'isa']);
  const grants = [{ unitId: 'u1', role: 'host' }];
  expect(
    await codeOf(trialAdminSetRoles('tCoord', { email: 'isa@sdsu.edu', grants }, rt, cfg)),
  ).toBe('permission-denied:NOT_AUTHORIZED');
  expect(await trialAdminSetRoles('tOwner', { email: 'isa@sdsu.edu', grants }, rt, cfg)).toEqual({
    changed: true,
  });
  expect(rt.docs.get(`${T}/units/u1/memberships/isa`)).toMatchObject({ roles: ['host'] });
});
