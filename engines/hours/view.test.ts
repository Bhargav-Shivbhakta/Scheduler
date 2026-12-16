import { expect, it } from 'vitest';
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
  ledgerAt,
  ledgerDoc,
  makeWorld,
  slotOf,
} from './testing.fakes';

const view = (
  w: ReturnType<typeof makeWorld>,
  units: readonly string[] = ['u1', 'u2'],
  week = WEEK,
) => w.run((tx) => ledgerView(tx, PERSON, week, units));

it('maps the ledger to the Rules input: allocated minutes across all units plus work minutes', async () => {
  const w = makeWorld();
  await w.run((tx) => addWork(tx, PERSON, slotOf(1), 'u1', START, 120));
  await w.run((tx) => addWork(tx, PERSON, slotOf(2, 'u2'), 'u2', START, 90));
  await w.run((_t, deps) => setAllocation(admin, PERSON, UNIT_PATH, WEEK, 480, 'correction', deps));
  // u1 explicit 480 + u2 default 300 = 780; work 210.
  expect(await view(w)).toEqual({ allocatedMinutes: 780, workMinutes: 210 });
});

it('treats a missing ledger document as an empty week with the membership defaults', async () => {
  const w = makeWorld();
  expect(await view(w, ['u1', 'u2'], '2027-W30')).toEqual({
    allocatedMinutes: 900,
    workMinutes: 0,
  });
  expect(await view(w, [], '2027-W30')).toEqual({ allocatedMinutes: 0, workMinutes: 0 });
});

it('always counts a stored allocation, even for a unit the caller left out', async () => {
  const w = makeWorld();
  w.store.seed(ledgerAt(), ledgerDoc({ allocatedByUnit: { u2: 700 } }));
  expect(await view(w, ['u1'])).toEqual({ allocatedMinutes: 1300, workMinutes: 0 });
});

it('feeds Rules checkEligibility: allocated across all units plus work decides the soft limit', async () => {
  const claim = async (workMinutes: number) => {
    const w = makeWorld();
    await w.run((tx) => addWork(tx, PERSON, slotOf(1), 'u1', START, workMinutes));
    const ledger = await view(w); // 600 + 300 allocated by default
    return checkEligibility({
      workerId: PID,
      isActiveMember: true,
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
        state: 'open',
        offeringId: 'off1',
        startsAt: START + DAY,
        endsAt: START + DAY + 50 * 60_000,
        creditMinutes: 90,
        holdBy: null,
        holdUntil: null,
      },
      event: { startsAt: START + DAY, endsAt: START + DAY + 50 * 60_000, status: 'locked' },
      unitPolicy: DEFAULT_UNIT_POLICY,
      orgPolicy: DEFAULT_ORG_POLICY,
      ledger,
      timeZone: 'America/Los_Angeles',
      now: NOW,
    });
  };
  expect(await claim(200)).toEqual({ ok: true, needsOverCapRequest: false }); // 900+200+90 = 1190
  expect(await claim(211)).toEqual({ ok: true, needsOverCapRequest: true }); // 900+211+90 = 1201 > 1200
});

it('fails closed on bad input and on a corrupt ledger', async () => {
  const w = makeWorld();
  expect(await codeOf(view(w, ['u1'], 'bad'))).toBe('INVALID_INPUT');
  expect(await codeOf(view(w, 'u1' as never))).toBe('INVALID_INPUT');
  expect(await codeOf(w.run((tx) => ledgerView(tx, 'x', WEEK, [])))).toBe('INVALID_INPUT');
  w.store.seed(ledgerAt(), ledgerDoc({ workMinutes: 5 }));
  expect(await codeOf(view(w))).toBe('LEDGER_INVALID');
  w.store.seed(ledgerAt(), ledgerDoc());
  expect(await codeOf(view(w, ['u3']))).toBe('NOT_A_MEMBER');
});
