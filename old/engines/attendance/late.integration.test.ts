import { expect, it } from 'vitest';
import { checkIn } from './check-in';
import { codeFor, windowOf } from './code';
import { hostConfirm } from './host-confirm';
import { contestLate, decideLate } from './late-contest';
import {
  EVENT_PATH,
  KEY_A,
  MIN,
  START,
  auditDocs,
  checkinOf,
  codeOf,
  ctxOf,
  ctxRoles,
  eventDocs,
  iso,
  makeWorld,
  windowDoc,
  windowPath,
} from './testing.fakes';
import type { World } from './testing.fakes';

const DAY = 24 * 60 * MIN;
const code = (w: World, pid = 'w1') => codeFor(KEY_A, 'e1', pid, windowOf(w.clock));
const arrive = async (w: World, at: number, shown: number | null = START - 5 * MIN) => {
  w.store.seed(windowPath, windowDoc({ firstCodeShownAt: shown === null ? null : iso(shown) }));
  w.clock = at;
  await checkIn(ctxOf('w1'), EVENT_PATH, code(w), w.deps);
  return w.store.at(checkinOf('w1')) as Record<string, unknown>;
};

it('[R-CHK-035] a code check-in after the start, with the code shown before it, is late', async () => {
  const w = makeWorld();
  expect((await arrive(w, START + 2 * MIN))['late']).toBe(true);
});

it('[R-CHK-035] at the start itself, and before it, it is not late', async () => {
  expect((await arrive(makeWorld(), START))['late']).toBe(false);
  expect((await arrive(makeWorld(), START - MIN))['late']).toBe(false);
});

it('[R-CHK-035] when the host first showed the code only after the start, nobody is late', async () => {
  const w = makeWorld();
  expect((await arrive(w, START + 3 * MIN, START + 2 * MIN))['late']).toBe(false);
});

it('[R-CHK-035] a host confirmation is never late, and the audit and event never carry it', async () => {
  const w = makeWorld();
  w.clock = START + 3 * MIN;
  await hostConfirm(ctxOf('h1', 'host'), EVENT_PATH, ['w1'], 'device_problem', w.deps);
  expect(w.store.at(checkinOf('w1'))?.['late']).toBeNull();
  const w2 = makeWorld();
  await arrive(w2, START + 2 * MIN);
  expect(JSON.stringify([auditDocs(w2.store), eventDocs(w2.store)])).not.toMatch(/"late"/);
});

const late = async () => {
  const w = makeWorld();
  await arrive(w, START + 2 * MIN);
  return w;
};
const ask = (w: World, reason: unknown = 'arrived_before_start', who = ctxOf('w1')) =>
  contestLate(who, checkinOf('w1'), reason, w.deps);
const decide = (w: World, outcome: unknown, who = ctxOf('a1', 'unit_admin')) =>
  decideLate(who, checkinOf('w1'), outcome, w.deps);

it('[R-CHK-041] the worker asks once; a second request is refused', async () => {
  const w = await late();
  await ask(w);
  expect(await codeOf(ask(w))).toBe('NOT_CONTESTABLE');
});

it('[R-CHK-041] a fixed reason only; a worker whose record is not late cannot ask', async () => {
  const w = await late();
  expect(await codeOf(ask(w, 'because I said so'))).toBe('INVALID_INPUT');
  expect(await codeOf(ask(w, 'other', ctxOf('w2')))).toBe('NOT_AUTHORIZED');
  const v = makeWorld();
  await arrive(v, START - MIN);
  expect(await codeOf(ask(v))).toBe('NOT_CONTESTABLE');
});

it('[R-CHK-041] it is open for 21 days from the check-in and not after', async () => {
  const w = await late();
  w.clock = START + 2 * MIN + 21 * DAY - 1;
  expect(await codeOf(ask(w))).toBe('OK');
  const v = await late();
  v.clock = START + 2 * MIN + 21 * DAY;
  expect(await codeOf(ask(v))).toBe('NOT_CONTESTABLE');
});

it('[R-CHK-041] a non-party unit admin upholds it: late cleared once, audited, the worker told by event', async () => {
  const w = await late();
  await ask(w);
  await decide(w, 'upheld');
  expect(w.store.at(checkinOf('w1'))).toMatchObject({ late: null, lateCleared: true });
  expect(eventDocs(w.store).at(-1)).toMatchObject({
    type: 'attendance.lateCleared',
    payload: { personId: 'w1' },
  });
  expect(await codeOf(decide(w, 'upheld'))).toBe('ALREADY_DECIDED');
});

it('[R-CHK-041] a rejected request leaves late as it was and sends no notice', async () => {
  const w = await late();
  await ask(w);
  await decide(w, 'rejected');
  expect(w.store.at(checkinOf('w1'))).toMatchObject({ late: true });
  expect(eventDocs(w.store).map((e) => e['type'])).not.toContain('attendance.lateCleared');
});

it('[R-CHK-041] the worker, a host of the event and a stranger cannot decide', async () => {
  const w = await late();
  await ask(w);
  expect(await codeOf(decide(w, 'upheld', ctxRoles('w1', ['worker', 'unit_admin'])))).toBe(
    'NOT_AUTHORIZED',
  );
  expect(await codeOf(decide(w, 'upheld', ctxRoles('h1', ['host', 'unit_admin'])))).toBe(
    'NOT_AUTHORIZED',
  );
  expect(await codeOf(decide(w, 'upheld', ctxOf('x1')))).toBe('NOT_AUTHORIZED');
  expect(await codeOf(decide(w, 'maybe'))).toBe('INVALID_INPUT');
});

it('[R-CHK-041] a request has a decide-by date 7 days out and tells the notice system', async () => {
  const w = await late();
  await ask(w);
  const doc = w.store.at(checkinOf('w1')) as { lateContest: { decideBy: string } };
  expect(doc.lateContest.decideBy).toBe(iso(w.clock + 7 * DAY));
  expect(eventDocs(w.store).at(-1)).toMatchObject({
    type: 'attendance.lateContested',
    payload: { personId: 'w1', decideBy: iso(w.clock + 7 * DAY) },
  });
});

it('[R-CHK-041] a rejected request is told to the worker, who keeps the late mark', async () => {
  const w = await late();
  await ask(w);
  await decide(w, 'rejected');
  expect(eventDocs(w.store).at(-1)).toMatchObject({
    type: 'attendance.lateRejected',
    payload: { personId: 'w1' },
  });
  expect(w.store.at(checkinOf('w1'))).toMatchObject({ late: true });
});
