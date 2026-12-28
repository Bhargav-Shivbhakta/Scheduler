import { expect, it } from 'vitest';
import { claimAny } from '../claim-any';
import { claimSlot } from '../claim';
import {
  ctxOf,
  DAY,
  errorOf,
  EVENT_PATH,
  iso,
  NOW,
  slotPath,
  trailDocs,
  UNIT_PATH,
} from '../testing.fakes';
import { requestOverCap } from './create';
import { ask, bookingDoc, doc, numbersOf, overWorld, reasonInput } from './testing.fakes';

const w1 = ctxOf('w1');

// over-limit claim: step one (no confirmation)
it('[R-HRS-021] [R-HRS-062] answers NEEDS_HOUR_REASON with the worker’s own numbers and holds nothing', async () => {
  const w = overWorld();
  const commits = w.store.commits.length;
  const { code, details } = await numbersOf(w);
  expect(code).toBe('NEEDS_HOUR_REASON');
  expect(details).toMatchObject({
    allocatedMinutes: 1150,
    workMinutes: 0,
    slotMinutes: 90,
    totalMinutes: 1240,
    softLimitMinutes: 1200,
    maxGradingMinutes: 1110,
    weekKey: '2027-W10',
    textVersion: 'worker-v2',
    expiresAt: iso(NOW + DAY),
  });
  expect(String(details['text'])).toContain(
    'I will tell my coordinator so all my hours are recorded and paid',
  );
  expect(w.store.commits.length).toBe(commits);
  expect(w.store.at(slotPath(1))).toMatchObject({ state: 'open', version: 1 });
  expect(w.store.paths(`${UNIT_PATH}/overcapRequests`)).toEqual([]);
});

it('[R-HRS-019] a claim that reaches exactly 20 hours is assigned; one minute over needs a request', async () => {
  const exact = overWorld({ grading: 1110 }); // 1110 + 90 = 1200
  expect(await claimAny(w1, EVENT_PATH, exact.runtime)).toMatchObject({ state: 'assigned' });
  const over = overWorld({ grading: 1111 }); // 1201
  expect((await numbersOf(over)).code).toBe('NEEDS_HOUR_REASON');
});

it('[R-HRS-055] while requests are off, claimAny and requestOverCap both answer HOUR_CAP_SOFT', async () => {
  const w = overWorld({ enabled: false });
  expect((await numbersOf(w)).code).toBe('HOUR_CAP_SOFT');
  const input = { ...reasonInput, textVersion: 'worker-v2', maxGradingMinutes: 1110 };
  expect((await errorOf(requestOverCap(w1, EVENT_PATH, input, w.runtime))).code).toBe(
    'HOUR_CAP_SOFT',
  );
  expect(w.store.paths(`${UNIT_PATH}/overcapRequests`)).toEqual([]);
});

it('[R-HRS-055] a switch that is missing, or not a boolean, also keeps requests off', async () => {
  const w = overWorld();
  w.store.seed('orgs/o1/flags/current', { surveysEnabled: true });
  expect((await numbersOf(w)).code).toBe('HOUR_CAP_SOFT');
  w.store.seed('orgs/o1/flags/current', { overCapRequestsEnabled: 'yes' });
  expect((await numbersOf(w)).code).toBe('RECORD_INVALID');
});

// over-limit claim: step two (confirmation)
it('[R-HRS-019] [R-HRS-020] holds one slot, writes the request and the booking reference, and emits the event', async () => {
  const w = overWorld();
  const r = await ask(w);
  expect(r).toMatchObject({ state: 'pending', version: 1, expiresAt: iso(NOW + DAY) });
  expect(doc(w, r.requestPath)).toMatchObject({
    personId: 'w1',
    state: 'pending',
    workerConfirmed: true,
    confirmedMaxGradingMinutes: 1110,
    confirmationTextVersion: 'worker-v2',
    otherCampusJob: 'no',
    reasonCode: 'no_grading_assigned',
    origin: 'claim',
    weekKey: '2027-W10',
    requestedMinutes: 90,
    coordinatorConfirmed: false,
    reminderAt: iso(NOW + DAY / 2),
    expiresAt: iso(NOW + DAY),
  });
  expect(bookingDoc(w, 'w1')?.['pending']).toHaveLength(1);
  expect(bookingDoc(w, 'w1')?.['assignments']).toEqual([]);
  const types = trailDocs(w.store).events.map((e) => e['type']);
  expect(types).toContain('overcap.requested');
});

it('[R-HRS-056] a wrong or missing maximum or text version gets the numbers again and holds nothing', async () => {
  const w = overWorld();
  const good = { ...reasonInput, textVersion: 'worker-v2', maxGradingMinutes: 1110 };
  for (const bad of [{ maxGradingMinutes: 1000 }, { textVersion: 'old' }]) {
    const e = await errorOf(requestOverCap(w1, EVENT_PATH, { ...good, ...bad }, w.runtime));
    expect(e).toMatchObject({ code: 'NEEDS_HOUR_REASON' });
  }
  const first = { reasonCode: good.reasonCode, otherCampusJob: good.otherCampusJob };
  expect((await errorOf(requestOverCap(w1, EVENT_PATH, first, w.runtime))).code).toBe(
    'NEEDS_HOUR_REASON',
  );
  expect(w.store.paths(`${UNIT_PATH}/overcapRequests`)).toEqual([]);
});

it('[R-HRS-056] stores the maximum the worker confirmed and the text version', async () => {
  const w = overWorld({ grading: 1000 });
  w.store.seedMember(`${UNIT_PATH}/memberships/w1`, {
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
    defaultGradingMinutesPerWeek: 1111,
  });
  const r = await ask(w, 'w1', { reasonCode: 'other', otherCampusJob: 'yes' });
  expect(doc(w, r.requestPath)).toMatchObject({
    confirmedMaxGradingMinutes: 1110,
    confirmationTextVersion: 'worker-v2',
    reasonCode: 'other',
    otherCampusJob: 'yes',
  });
});

it('refuses reasons and answers that are not on the fixed lists, and extra worker input', async () => {
  const w = overWorld();
  const base = { ...reasonInput, textVersion: 'worker-v2', maxGradingMinutes: 1110 };
  const bad = [
    { ...base, reasonCode: 'event_moved' },
    { ...base, reasonCode: 'I was sick' },
    { ...base, otherCampusJob: 'maybe' },
    { ...base, textVersion: 7 },
    { ...base, maxGradingMinutes: 1.5 },
    { ...base, maxGradingMinutes: -1 },
    null,
    [],
  ];
  for (const input of bad)
    expect((await errorOf(requestOverCap(w1, EVENT_PATH, input, w.runtime))).code).toBe(
      'INVALID_INPUT',
    );
});

it('refuses a request when the worker already holds a slot or the slot needs no request', async () => {
  const w = overWorld({ grading: 100 });
  await claimSlot(w1, slotPath(1), w.runtime);
  const input = { ...reasonInput, textVersion: 'worker-v2', maxGradingMinutes: 0 };
  expect((await errorOf(requestOverCap(w1, EVENT_PATH, input, w.runtime))).code).toBe(
    'INVALID_INPUT',
  );
  const free = overWorld({ grading: 100 });
  expect((await errorOf(requestOverCap(w1, EVENT_PATH, input, free.runtime))).code).toBe(
    'INVALID_INPUT',
  );
});

it('refuses a host, a person outside the unit and a bad event path', async () => {
  const w = overWorld();
  const input = { ...reasonInput, textVersion: 'worker-v2', maxGradingMinutes: 1110 };
  const host = ctxOf('h1', 'host');
  expect((await errorOf(requestOverCap(host, EVENT_PATH, input, w.runtime))).code).toBe(
    'NOT_AUTHORIZED',
  );
  expect((await errorOf(requestOverCap(w1, 'orgs/o1/units/u1', input, w.runtime))).code).toBe(
    'INVALID_INPUT',
  );
  expect((await errorOf(requestOverCap({}, EVENT_PATH, input, w.runtime))).code).toBe(
    'INVALID_INPUT',
  );
});
