import { readFileSync } from 'node:fs';
import { expect, it } from 'vitest';
import { requireRole, resolveSessionChecked } from '@scheduler/engine-identity';
import { prefsGet } from './api-prefs';
import { notificationsCallableCode } from './notifications-handlers';
import { makeRuntime } from './notifications-runtime.fakes';
import { trialAddClass, trialAdminList } from './trial-handlers';
import { trialRuntime, UNIT } from './trial-handlers.fakes';

interface Case {
  name: string;
  person: string;
  phone: boolean;
  call: string;
  error?: string;
  needsSecondFactor?: boolean;
  unlocks?: string[];
}
const { cases } = JSON.parse(
  readFileSync(new URL('../../../docs/contracts/trial-gate-cases.json', import.meta.url), 'utf8'),
) as { cases: Case[] };

const TOKENS: Record<string, string> = {
  fresh: 'tFresh',
  prof: 'tProf',
  isa: 'tIsa',
  ownerTotp: 'tOwnerTotp',
  coord: 'tCoord',
  profV1: 'tProfOld',
};

function setup(c: Case) {
  const identity = trialRuntime();
  const base = identity.tokens.get('tProf');
  if (c.person === 'prof' && !c.phone)
    identity.tokens.set('tProfNo', { ...(base as object), secondFactor: undefined } as never);
  if (c.person === 'coord')
    identity.tokens.set('tCoordNo', {
      ...(identity.tokens.get('tCoord') as object),
      secondFactor: undefined,
    } as never);
  const isaNo = identity.tokens.get('tIsa');
  if (c.person === 'isa')
    identity.tokens.set('tIsaNo', { ...(isaNo as object), secondFactor: undefined } as never);
  if (c.person === 'coord')
    identity.tokens.set('tCoordNo', {
      ...(identity.tokens.get('tCoord') as object),
      secondFactor: undefined,
    } as never);
  const noPhone: Record<string, string> = { prof: 'tProfNo', isa: 'tIsaNo', coord: 'tCoordNo' };
  const token = c.phone
    ? (TOKENS[c.person] as string)
    : (noPhone[c.person] ?? (TOKENS[c.person] as string));
  return { identity, token };
}

const code = (e: unknown): string => {
  const out = notificationsCallableCode(e) as { code: string; appCode?: string };
  return out.appCode ?? out.code;
};

for (const c of cases) {
  it(`[R-SEC-068] contract (real handlers): ${c.name}`, async () => {
    const { identity, token } = setup(c);
    const rt = makeRuntime({ identity }).rt;
    let result: unknown = 'ok';
    let error = 'ok';
    try {
      if (c.call === 'prefs.get') result = await prefsGet(token, {}, rt);
      else if (c.call === 'hostCall')
        await trialAddClass(
          token,
          { unitPath: UNIT, courseCode: 'CS 1', title: 'T', termId: 't1', hostId: 'prof' },
          identity,
        );
      else if (c.call === 'adminCall')
        await identity.transact(async (deps) =>
          requireRole(await resolveSessionChecked(token, deps), UNIT, 'unit_admin'),
        );
      else await trialAdminList(token, {}, identity);
    } catch (e) {
      error = code(e);
    }
    expect(error).toBe(c.error ?? 'ok');
    if (c.call !== 'prefs.get' || c.error !== undefined) return;
    const out = result as { needsSecondFactor?: true; unlocks?: string[] };
    expect(out.needsSecondFactor === true).toBe(c.needsSecondFactor === true);
    if (c.unlocks !== undefined) expect(out.unlocks).toEqual(c.unlocks);
  });
}
