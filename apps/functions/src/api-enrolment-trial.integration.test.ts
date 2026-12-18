import { beforeEach, expect, it } from 'vitest';
import { enrolmentConfirm, enrolmentStatus } from './api-enrolment';
import type { MemoryRuntime } from './memory-runtime.fakes';
import { T, codeOf, trialRuntime } from './trial-handlers.fakes';

let rt: MemoryRuntime;
beforeEach(() => {
  rt = trialRuntime();
});

/** The booking runtime is a trap: reaching it proves the trial gate let the call through. */
const REACHED = new Error('REACHED');
const trap = new Proxy(
  {},
  {
    get: () => () => {
      throw REACHED;
    },
  },
);
const api = () => ({ identity: rt, booking: trap, store: {}, newId: () => 'x' }) as never;
const body = { offeringPath: `${T}/units/u1/offerings/off1`, termId: 't1' };
const reached = async (p: Promise<unknown>): Promise<boolean> => {
  try {
    await p;
  } catch (e) {
    return e === REACHED || (e as Error).message === 'REACHED';
  }
  return false;
};

it('[R-ACC-020] enrolment.confirm and enrolment.status are worker calls that work in a trial org once the notice is agreed to', async () => {
  expect(await reached(enrolmentConfirm('tIsa', body, api()))).toBe(true);
  expect(await reached(enrolmentStatus('tIsa', body, api()))).toBe(true);
});

it('[R-ACC-020] in a trial org, a person who has not agreed to the notice is refused before either enrolment call reads anything', async () => {
  for (const fn of [enrolmentConfirm, enrolmentStatus]) {
    expect(await reached(fn('tFresh', body, api()))).toBe(false);
    expect(await codeOf(fn('tFresh', body, api()))).toBe('permission-denied:TRIAL_NOTICE_REQUIRED');
  }
});
