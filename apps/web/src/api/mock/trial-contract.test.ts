import { readFileSync } from 'node:fs';
import { expect, it } from 'vitest';
import { ApiError } from '../errors';
import type { CallableName } from '../types';
import { createMockServer } from './server';
import { ADMIN_ONLY, HOST_ONLY, trialGuard } from './trial';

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
  readFileSync(
    new URL('../../../../../docs/contracts/trial-gate-cases.json', import.meta.url),
    'utf8',
  ),
) as { cases: Case[] };

/** The mock in the state that case describes (the mock has one trial person: a host or an ISA). */
function server(c: Case) {
  const s = createMockServer({
    now: () => Date.parse('2026-12-17T10:00:00Z'),
    surveys: false,
    scenarios: [],
    failures: [],
  });
  s.state.trial.ackRequired = c.person === 'fresh' || c.person === 'profV1';
  s.state.trial.phoneRequired = ['prof', 'coord', 'ownerTotp'].includes(c.person) && !c.phone;
  return s;
}

const outcome = async (c: Case): Promise<string> => {
  const s = server(c);
  try {
    if (c.call === 'hostCall') trialGuard(s.state, HOST_ONLY[0] as CallableName);
    else if (c.call === 'adminCall') trialGuard(s.state, ADMIN_ONLY[0] as CallableName);
    else await s.call(c.call as CallableName, {});
    return 'ok';
  } catch (e) {
    return e instanceof ApiError ? e.code : 'other';
  }
};

for (const c of cases) {
  it(`[R-SEC-068] contract (mock): ${c.name}`, async () => {
    expect(await outcome(c)).toBe(c.error ?? 'ok');
    if (c.call !== 'prefs.get' || c.error !== undefined) return;
    const out = (await server(c).call('prefs.get', {})) as {
      needsSecondFactor?: true;
      unlocks?: string[];
    };
    expect(out.needsSecondFactor === true).toBe(c.needsSecondFactor === true);
    if (c.unlocks !== undefined) expect(out.unlocks).toEqual(c.unlocks);
  });
}
