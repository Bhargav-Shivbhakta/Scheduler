import { expect, it } from 'vitest';
import { claimAny } from '../claim-any';
import { claimSlot } from '../claim';
import {
  assignmentOf,
  ctxOf,
  DAY,
  errorOf,
  EVENT_PATH,
  iso,
  NOW,
  seedEvent,
  slotPath,
  START,
  trailDocs,
  UNIT_PATH,
} from '../testing.fakes';
import { requestOverCap } from './create';
import { decideOverCap } from './decide';
import { withdrawOverCap } from './withdraw';
import { ADMIN, ask, DECLINE, doc, numbersOf, overWorld, reasonInput } from './testing.fakes';

const w1 = ctxOf('w1');

// the time left before the event (P-40)
const at = (ms: number) => {
  const w = overWorld();
  w.clock = ms;
  return w;
};

it('[R-HRS-054] asked more than a day ahead, it lasts 24 hours from the ask', async () => {
  const w = at(START - 5 * DAY);
  const r = await ask(w);
  expect(r.expiresAt).toBe(iso(START - 4 * DAY));
});

it('[R-HRS-054] asked later, it ends 24 hours before the event starts', async () => {
  const w = at(START - 40 * 3_600_000);
  const r = await ask(w);
  expect(r.expiresAt).toBe(iso(START - DAY));
  expect(doc(w, r.requestPath)).toMatchObject({ reminderAt: iso(START - 32 * 3_600_000) });
});

it('[R-HRS-054] exactly 60 minutes left is allowed; 59 minutes is OVER_CAP_TOO_LATE and holds nothing', async () => {
  const ok = at(START - 25 * 3_600_000);
  expect((await ask(ok)).expiresAt).toBe(iso(START - DAY));
  const late = at(START - 25 * 3_600_000 + 60_000);
  expect((await numbersOf(late)).code).toBe('OVER_CAP_TOO_LATE');
  const input = { ...reasonInput, textVersion: 'worker-v2', maxGradingMinutes: 1110 };
  expect((await errorOf(requestOverCap(w1, EVENT_PATH, input, late.runtime))).code).toBe(
    'OVER_CAP_TOO_LATE',
  );
  expect(late.store.paths(`${UNIT_PATH}/overcapRequests`)).toEqual([]);
  expect(late.store.at(slotPath(1))).toMatchObject({ state: 'open', version: 1 });
});

// fair holds (R-HRS-057)
it('[R-HRS-057] holds the slot for others without naming anyone: no private assignment is written', async () => {
  const w = overWorld();
  const r = await ask(w);
  const slot = w.store.at(r.slotPath);
  expect(slot).toMatchObject({ state: 'open', held: true, updatedBy: 'system' });
  expect(JSON.stringify(slot)).not.toContain('w1');
  expect(w.store.at(`${r.slotPath}/private/assignment`)).toMatchObject({ assigneeId: null });
  expect(w.store.at(`${r.slotPath}/private/hold`)).toMatchObject({ until: NOW + DAY });
  expect(r.state).toBe('pending');
});

it('[R-HRS-057] nobody else can claim the held slot; a second worker gets the other one', async () => {
  const w = overWorld({ workers: ['w1', 'w2'], slots: 1, grades: { w2: 100 } });
  await ask(w);
  expect((await errorOf(claimSlot(ctxOf('w2'), slotPath(1), w.runtime))).reason).toBe(
    'HOLD_BY_OTHER',
  );
  expect((await errorOf(claimAny(ctxOf('w2'), EVENT_PATH, w.runtime))).code).toBe('SLOT_TAKEN');
  expect(w.store.at(assignmentOf(1))).toMatchObject({ assigneeId: null });
});

it('[R-HRS-057] one open request per week: a second ask in the same week is REQUEST_ALREADY_PENDING', async () => {
  const w = overWorld({ slots: 1 });
  seedEvent(w.store, 'e2', START + DAY, 1);
  await ask(w);
  const input = { ...reasonInput, textVersion: 'worker-v2', maxGradingMinutes: 1110 };
  const e2 = 'orgs/o1/units/u1/events/e2';
  expect((await errorOf(requestOverCap(w1, e2, input, w.runtime))).code).toBe(
    'REQUEST_ALREADY_PENDING',
  );
  expect(w.store.paths(`${UNIT_PATH}/overcapRequests`)).toHaveLength(1);
});

it('[R-HRS-057] a request that ran out no longer blocks a new one the same week', async () => {
  const w = overWorld({ slots: 1 });
  seedEvent(w.store, 'e2', START + DAY, 1);
  await ask(w);
  w.clock = NOW + DAY; // exactly at the expiry
  const second = await ask(w, 'w1', {}, `${UNIT_PATH}/events/e2`);
  expect(second.state).toBe('pending');
});

it('[R-HRS-057] an open request counts for time conflicts on the worker’s later claims', async () => {
  const w = overWorld({ slots: 1 });
  seedEvent(w.store, 'e2', START + 1_800_000, 1); // overlaps the held slot
  await ask(w, 'w1');
  const e = await errorOf(claimAny(w1, 'orgs/o1/units/u1/events/e2', w.runtime));
  expect(e).toMatchObject({ code: 'NOT_ELIGIBLE', reason: 'TIME_CONFLICT' });
});

it('[R-HRS-057] an open request counts for the weekly cap on later claims', async () => {
  const w = overWorld({ slots: 1 });
  const cap = w.store.at<Record<string, unknown>>(`${UNIT_PATH}/policies/current`);
  w.store.seed(`${UNIT_PATH}/policies/current`, { ...cap, weeklyClaimCap: 1 });
  seedEvent(w.store, 'e2', START + DAY, 1);
  await ask(w, 'w1');
  const e = await errorOf(claimAny(w1, 'orgs/o1/units/u1/events/e2', w.runtime));
  expect(e).toMatchObject({ code: 'NOT_ELIGIBLE', reason: 'WEEKLY_CAP' });
});

it('[R-HRS-057] no hold is placed for a request that could never be approved', async () => {
  const w = overWorld({ grading: 30 });
  w.store.seedMember('orgs/o1/units/u2/memberships/w1', {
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
  });
  const e = await errorOf(claimAny(w1, EVENT_PATH, w.runtime));
  expect(e).toMatchObject({ code: 'OVER_CAP_NOT_APPROVABLE' });
  expect(e.message).toBe(
    "Your coordinator can't approve this request in this department, because of how your hours are split between appointments. You don't need to do anything.",
  );
  expect(w.store.paths(`${UNIT_PATH}/overcapRequests`)).toEqual([]);
  expect(w.store.at(slotPath(1))).toMatchObject({ version: 1, held: false });
});

it('[R-HRS-034] the hard limit is never overridable: work alone over it is HOUR_CAP_HARD', async () => {
  const w = overWorld({ grading: 0 });
  w.store.seed(`orgs/o1/people/w1/ledgers/2027-W10`, {
    allocatedByUnit: { u1: 0 },
    workMinutes: 1200,
    entries: [{ slotPath: 'orgs/o1/units/u1/events/e9/slots/s1', unitId: 'u1', minutes: 1200 }],
    version: 1,
  });
  expect((await errorOf(claimAny(w1, EVENT_PATH, w.runtime))).code).toBe('HOUR_CAP_HARD');
});

it('[R-HRS-057] a hold that ran out reads as open: the next claim takes the slot and the old request ends as expired', async () => {
  const w = overWorld({ workers: ['w1', 'w2'], slots: 1, grades: { w2: 100 } });
  const r = await ask(w);
  w.clock = NOW + DAY;
  const claimed = await claimAny(ctxOf('w2'), EVENT_PATH, w.runtime);
  expect(claimed).toMatchObject({ state: 'assigned' });
  expect(doc(w, r.requestPath)).toMatchObject({ state: 'expired', decidedBy: null });
  expect(w.store.at(`${slotPath(1)}/private/hold`)).toBeUndefined();
  const types = trailDocs(w.store).events.map((e) => e['type']);
  expect(types).toContain('overcap.expired');
});

it('a slot whose hold record has no request, or a request that is still running, is a broken record and fails closed', async () => {
  const w = overWorld({ workers: ['w1', 'w2'], slots: 1, grades: { w2: 100 } });
  const r = await ask(w);
  const hold = `${r.slotPath}/private/hold`;
  w.clock = NOW + DAY;
  w.store.seed(hold, { requestId: 'missing', until: NOW + DAY });
  expect((await errorOf(claimAny(ctxOf('w2'), EVENT_PATH, w.runtime))).code).toBe('RECORD_INVALID');
  w.clock = NOW; // the real request is still running, yet the hold shows an earlier end
  w.store.seed(hold, { requestId: r.requestPath.split('/').pop(), until: NOW - 60_000 });
  expect((await errorOf(claimSlot(ctxOf('w2'), slotPath(1), w.runtime))).code).toBe(
    'RECORD_INVALID',
  );
});

// one request per event (R-HRS-063)
const endings: [string, (w: ReturnType<typeof overWorld>, path: string) => Promise<unknown>][] = [
  ['withdrawn', (w, path) => withdrawOverCap(ctxOf('w1'), path, w.runtime)],
  ['declined', (w, path) => decideOverCap(ADMIN, path, DECLINE, 1, w.runtime)],
  ['expired', async (w) => void (w.clock = NOW + DAY)],
];
for (const [name, end] of endings) {
  it(`[R-HRS-063] once a request is ${name}, a new request for the same event is refused`, async () => {
    const w = overWorld();
    const r = await ask(w);
    await end(w, r.requestPath);
    const e = await errorOf(claimAny(ctxOf('w1'), EVENT_PATH, w.runtime));
    expect(e).toMatchObject({ code: 'REQUEST_ALREADY_MADE' });
    expect(w.store.paths(`${UNIT_PATH}/overcapRequests/`)).toHaveLength(1);
  });
}
