import { expect, it } from 'vitest';
import { previewForUnit } from '../../hours';
import { ctxOf, errorOf, ledgerOf, UNIT_PATH } from '../testing.fakes';
import type { World } from '../testing.fakes';
import { decideOverCap } from './decide';
import { ADMIN, APPROVE, ask, doc, overWorld } from './testing.fakes';

const OTHER = {
  roles: ['worker'],
  workerAccess: {
    startsAt: '2020-01-01T00:00:00.000Z',
    endsAt: '2099-01-01T00:00:00.000Z',
    kind: 'term',
    termIds: [],
    setBy: 'import',
    noticeSentFor: null,
  },
  active: true,
  defaultGradingMinutesPerWeek: 1150,
};

/** The coordinator's view of w1's request, from the same Hours preview `approve` uses. */
async function view(w: World, requestPath: string) {
  const r = doc(w, requestPath) as { slotPath: string; expiresAt: string };
  const slot = doc(w, r.slotPath) as { startsAt: string; creditMinutes: number };
  const input = {
    slotPath: r.slotPath,
    startsAt: Date.parse(slot.startsAt),
    minutes: slot.creditMinutes,
    requestExpiresAt: Date.parse(r.expiresAt),
  };
  const c = { ...ctxOf('w1'), units: { u1: ['worker'] as const } };
  return w.runtime.transact((s) =>
    previewForUnit(s.tx, c, 'orgs/o1/people/w1', UNIT_PATH, input, s),
  );
}

it('[R-API-044] approvable is true exactly when decide approves, from the same fixture', async () => {
  const w = overWorld();
  const r = await ask(w);
  const v = await view(w, r.requestPath);
  expect(v.approvable).toBe(true);
  expect(v.maxGradingMinutes).toBe(1110);
  expect((await decideOverCap(ADMIN, r.requestPath, APPROVE, 1, w.runtime)).state).toBe('approved');
});

it('[R-API-044] approvable is false exactly when decide refuses with ALLOCATION_TOO_LOW', async () => {
  const w = overWorld();
  const r = await ask(w);
  w.store.seedMember('orgs/o1/units/u2/memberships/w1', OTHER);
  w.store.seed(ledgerOf('w1'), {
    allocatedByUnit: { u1: 20, u2: 1150 },
    workMinutes: 0,
    entries: [],
    version: 1,
  });
  const v = await view(w, r.requestPath);
  expect(v.approvable).toBe(false);
  expect(v.maxGradingMinutes).toBe(0);
  expect((await errorOf(decideOverCap(ADMIN, r.requestPath, APPROVE, 1, w.runtime))).code).toBe(
    'ALLOCATION_TOO_LOW',
  );
});

it('[R-API-036] [R-HRS-044] a worker split across two units: the numbers are this unit’s only, never the total', async () => {
  const w = overWorld();
  const r = await ask(w);
  w.store.seedMember('orgs/o1/units/u2/memberships/w1', OTHER);
  w.store.seed(ledgerOf('w1'), {
    allocatedByUnit: { u1: 300, u2: 800 },
    workMinutes: 150,
    entries: [
      { slotPath: 'orgs/o1/units/u1/events/e9/slots/s1', unitId: 'u1', minutes: 50 },
      { slotPath: 'orgs/o1/units/u2/events/e9/slots/s1', unitId: 'u2', minutes: 100 },
    ],
    version: 1,
  });
  const v = await view(w, r.requestPath);
  expect(v.allocatedMinutes).toBe(300);
  expect(v.workMinutes).toBe(50 + 90);
  const total = 300 + 800 + 150 + 90;
  expect(Object.values(v)).not.toContain(total);
  expect(Object.values(v)).not.toContain(800);
  expect(Object.values(v)).not.toContain(100);
});
