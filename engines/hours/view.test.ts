import { expect, it } from 'vitest';
import type { Ctx } from '../identity';
import { DEFAULT_ORG_POLICY, DEFAULT_UNIT_POLICY, checkEligibility } from '../rules';
import { setAllocation } from './allocation';
import { ledgerView } from './view';
import { addWork } from './work';
import {
  DAY,
  NOW,
  PERSON,
  PID,
  START,
  UNIT_PATH,
  WEEK,
  admin,
  codeOf,
  otherUnitAdmin,
  ledgerAt,
  ledgerDoc,
  makeWorld,
  slotOf,
} from './testing.fakes';

const view = (w: ReturnType<typeof makeWorld>, week = WEEK) =>
  w.run((tx) => ledgerView(tx, PERSON, week));

it('maps the ledger to the Rules input: every stored allocation plus work minutes', async () => {
  const w = makeWorld();
  await w.run((tx, deps) => addWork(tx, PERSON, slotOf(1), 'u1', START, 120, deps));
  await w.run((tx, deps) => addWork(tx, PERSON, slotOf(2, 'u2'), 'u2', START, 90, deps));
  await w.run((_t, deps) => setAllocation(admin, PERSON, UNIT_PATH, WEEK, 480, 'correction', deps));
  await w.run((_t, deps) =>
    setAllocation(otherUnitAdmin, PERSON, 'orgs/orgA/units/u2', WEEK, 300, 'correction', deps),
  );
  expect(await view(w)).toEqual({ allocatedMinutes: 780, workMinutes: 210 });
});

it('[R-HRS-046] counts the membership defaults of every active unit when none is stored', async () => {
  const w = makeWorld();
  expect(await view(w, '2027-W30')).toEqual({ allocatedMinutes: 900, workMinutes: 0 }); // 600 + 300
});

it('[R-HRS-046] sums every unit stored in the ledger, whatever the caller knows, and reads memberships on the server', async () => {
  const w = makeWorld();
  w.store.seed(ledgerAt(), ledgerDoc({ allocatedByUnit: { u2: 700, u3: 50, u1: 10 } }));
  expect(await view(w)).toEqual({ allocatedMinutes: 760, workMinutes: 0 });
  // memberships are loaded by the engine itself (R-HRS-046): both of the person's units are read
  expect(w.store.readPaths.filter((p) => p.includes('/memberships/pw1')).sort()).toEqual([
    'orgs/orgA/units/u1/memberships/pw1',
    'orgs/orgA/units/u2/memberships/pw1',
  ]);
});

const claimInput = (ledger: { allocatedMinutes: number; workMinutes: number }) => ({
  workerId: PID,
  isActiveMember: true,
  access: { startsAt: 0, endsAt: Number.MAX_SAFE_INTEGER },
  booking: {
    assignments: [],
    busy: [],
    enrolledOfferingIds: [],
    pendingSurveyCount: 0,
    activeHold: null,
    holdsToday: 0,
    holdsDayKey: null,
  },
  slot: {
    path: slotOf(2),
    state: 'open' as const,
    offeringId: 'off1',
    startsAt: START + DAY,
    endsAt: START + DAY + 50 * 60_000,
    creditMinutes: 90,
    holdBy: null,
    holdUntil: null,
  },
  event: { startsAt: START + DAY, endsAt: START + DAY + 50 * 60_000, status: 'locked' as const },
  unitPolicy: DEFAULT_UNIT_POLICY,
  orgPolicy: DEFAULT_ORG_POLICY,
  ledger,
  timeZone: 'America/Los_Angeles',
  now: NOW,
});

it('feeds Rules checkEligibility: allocated across all units plus work decides the soft limit', async () => {
  const claim = async (workMinutes: number) => {
    const w = makeWorld();
    await w.run((tx, deps) => addWork(tx, PERSON, slotOf(1), 'u1', START, workMinutes, deps));
    const set = (ctx: Ctx, unit: string, minutes: number) =>
      w.run((_t, deps) => setAllocation(ctx, PERSON, unit, WEEK, minutes, 'correction', deps));
    await set(admin, UNIT_PATH, 600);
    await set(otherUnitAdmin, 'orgs/orgA/units/u2', 300);
    return checkEligibility(claimInput(await view(w))); // 600 + 300 allocated
  };
  expect(await claim(200)).toEqual({ ok: true, needsOverCapRequest: false }); // 900+200+90 = 1190
  expect(await claim(211)).toEqual({ ok: true, needsOverCapRequest: true }); // 900+211+90 = 1201 > 1200
});

it('[R-HRS-045] fails closed on bad input and on a corrupt ledger', async () => {
  const w = makeWorld();
  expect(await codeOf(view(w, 'bad'))).toBe('INVALID_INPUT');
  expect(await codeOf(w.run((tx) => ledgerView(tx, 'x', WEEK)))).toBe('INVALID_INPUT');
  w.store.seed(ledgerAt(), ledgerDoc({ workMinutes: 5 }));
  expect(await codeOf(view(w))).toBe('LEDGER_INVALID');
});

it('[R-HRS-051] memberships are found by organization and person, never another person or organization', async () => {
  const w = makeWorld(); // no unit document exists in this world: the memberships are still found
  w.store.seedMember('orgs/orgA/units/u1/memberships/pw2', { roles: ['worker'], active: true });
  w.store.seedMember('orgs/orgB/units/u1/memberships/pw1', { roles: ['worker'], active: true });
  expect(await view(w)).toEqual({ allocatedMinutes: 900, workMinutes: 0 });
  const read = w.store.readPaths.filter((p) => p.includes('/memberships/'));
  expect(read).not.toContain('orgs/orgA/units/u1/memberships/pw2');
  expect(read.some((p) => p.startsWith('orgs/orgB/'))).toBe(false);
  expect(read).toContain('orgs/orgA/units/u2/memberships/pw1');
});
