import { expect, it } from 'vitest';
import { runFanOut, shuffled, startFanOut, type JobSpec } from './jobs';
import { EVENT_PATH, ORG, World } from './testing.ports.fakes';
import { FAN_OUT_PAGE } from './types';

const spec: JobSpec = {
  kind: 'slots_open',
  eventId: 'e1',
  unitId: 'u1',
  data: { path: EVENT_PATH },
  startsAt: null,
  audience: 'eligible',
  target: EVENT_PATH,
};
const JOB = `orgs/${ORG}/notificationJobs/e1_slots_open`;
const fan = (w: World) => ({
  now: w.now,
  newId: w.newId,
  run: w.run,
  jobs: w.jobs,
  audience: w.audience,
  log: w.log,
});

it('starts a job once and ignores a second start', async () => {
  const w = new World();
  expect(await w.run((tx) => startFanOut(tx, ORG, spec, w))).toBe('started');
  expect(await w.run((tx) => startFanOut(tx, ORG, spec, w))).toBe('exists');
  expect(w.store.at(JOB)).toMatchObject({ done: false, cursor: null, kind: 'slots_open' });
});

it('queues one message per eligible worker and finishes the job', async () => {
  const w = new World();
  await w.run((tx) => startFanOut(tx, ORG, spec, w));
  expect(await runFanOut(fan(w))).toEqual({ jobs: 1, pages: 1, failed: 0 });
  expect(w.outbox().map((m) => m.recipientId)).toEqual(['pw1', 'pw2', 'pw3']);
  expect(w.store.at(JOB)).toMatchObject({ done: true, cursor: null });
  expect(await runFanOut(fan(w))).toEqual({ jobs: 0, pages: 0, failed: 0 });
});

it('works through pages of 200 and a repeated page queues nothing twice', async () => {
  const w = new World();
  w.workers = Array.from({ length: FAN_OUT_PAGE * 2 + 5 }, (_, i) => `p${i}`);
  await w.run((tx) => startFanOut(tx, ORG, spec, w));
  expect(await runFanOut(fan(w))).toEqual({ jobs: 1, pages: 3, failed: 0 });
  expect(w.outbox()).toHaveLength(FAN_OUT_PAGE * 2 + 5);
  w.store.seed(JOB, { ...(w.store.at(JOB) as object), done: false, cursor: null });
  await runFanOut(fan(w));
  expect(w.outbox()).toHaveLength(FAN_OUT_PAGE * 2 + 5);
});

it('uses the active workers of the organization for an organization-wide job', async () => {
  const w = new World();
  const all: JobSpec = {
    ...spec,
    kind: 'weekly_summary',
    eventId: '2027-W10',
    data: { weekKey: '2027-W10' },
    audience: 'workers',
    target: ORG,
  };
  await w.run((tx) => startFanOut(tx, ORG, all, w));
  await runFanOut(fan(w));
  expect(w.outbox().map((m) => m.kind)).toEqual([
    'weekly_summary',
    'weekly_summary',
    'weekly_summary',
  ]);
});

it('stops a job that finishes in the middle of a run, and skips one that vanished', async () => {
  const w = new World();
  await w.run((tx) => startFanOut(tx, ORG, spec, w));
  const gone = {
    ...fan(w),
    jobs: { listOpen: () => Promise.resolve([{ orgId: ORG, id: 'zzz' }]) },
  };
  expect(await runFanOut(gone)).toEqual({ jobs: 1, pages: 1, failed: 0 });
  expect(w.outbox()).toEqual([]);
});

const FAIL = new Error('boom');
const poisoned = (w: World) => ({
  ...w.audience,
  eligibleWorkers: (_o: string, target: string, cursor: string | null, limit: number) =>
    target.includes('bad')
      ? Promise.reject(FAIL)
      : w.audience.eligibleWorkers(ORG, target, cursor, limit),
});

it('[R-NOT-027] refuses an audience page bigger than asked, writing nothing, and counts it as a failure', async () => {
  const w = new World();
  await w.run((tx) => startFanOut(tx, ORG, spec, w));
  const big = {
    personIds: Array.from({ length: FAN_OUT_PAGE + 1 }, (_, i) => `p${i}`),
    next: null,
  };
  const d = { ...fan(w), audience: { ...w.audience, eligibleWorkers: () => Promise.resolve(big) } };
  expect(await runFanOut(d)).toMatchObject({ failed: 1 });
  expect(w.outbox()).toEqual([]);
  expect(w.store.at(JOB)).toMatchObject({ failures: 1, parked: false, done: false });
});

it('[R-NOT-027] a poisoned job never stops the others, and is parked with an ops alert on the third failure', async () => {
  const w = new World();
  const bad = { ...spec, eventId: 'bad1', target: `${EVENT_PATH.replace('e1', 'bad')}` };
  await w.run((tx) => startFanOut(tx, ORG, bad, w));
  await w.run((tx) => startFanOut(tx, ORG, spec, w));
  const d = { ...fan(w), audience: poisoned(w) };
  expect(await runFanOut(d)).toMatchObject({ jobs: 2, failed: 1 });
  expect(w.outbox().map((m) => m.recipientId)).toEqual(['pw1', 'pw2', 'pw3']);
  await runFanOut(d);
  expect(w.logs.map((l) => l[0])).not.toContain('ops alert: fan-out job parked');
  await runFanOut(d);
  const badJob = `orgs/${ORG}/notificationJobs/bad1_slots_open`;
  expect(w.store.at(badJob)).toMatchObject({ failures: 3, parked: true, done: true });
  expect(w.logs.map((l) => l[0])).toContain('ops alert: fan-out job parked');
  expect(await runFanOut(d)).toMatchObject({ jobs: 0 });
});

it('[R-NOT-027] still moves on when a failure cannot be recorded, and ignores a job that vanished meanwhile', async () => {
  const w = new World();
  await w.run((tx) =>
    startFanOut(tx, ORG, { ...spec, eventId: 'bad1', target: 'orgs/orgA/units/u1/events/bad' }, w),
  );
  let calls = 0;
  const run: typeof w.run = (fn) => (++calls > 1 ? Promise.reject(FAIL) : w.run(fn));
  const out = await runFanOut({ ...fan(w), run, audience: poisoned(w) });
  expect(out.failed).toBe(1);
  expect(w.logs.map((l) => l[0])).toContain('fan-out failure not recorded');
  const gone = { listOpen: () => Promise.resolve([{ orgId: ORG, id: 'nothing' }]) };
  const lost = { ...fan(w), jobs: gone, run: w.run };
  expect(await runFanOut(lost)).toMatchObject({ failed: 0 });
  const swap = {
    ...fan(w),
    jobs: gone,
    audience: { ...w.audience, eligibleWorkers: () => Promise.reject(FAIL) },
  };
  expect(await runFanOut(swap)).toMatchObject({ failed: 0 });
});

it('[R-NOT-026] a competitive fan-out is released in a random order, not in person-ID order', async () => {
  const w = new World();
  w.workers = Array.from({ length: 40 }, (_, i) => `p${String(i).padStart(2, '0')}`);
  await w.run((tx) => startFanOut(tx, ORG, spec, w));
  let n = 0;
  await runFanOut({ ...fan(w), randomInt: (max) => (n++ * 7) % max });
  const order = w
    .outbox()
    .sort(
      (a, b) =>
        a.sendAfter.localeCompare(b.sendAfter) || a.recipientId.localeCompare(b.recipientId),
    );
  const ids = order.map((m) => m.recipientId);
  expect(ids).not.toEqual([...ids].sort());
  expect(new Set(order.map((m) => m.sendAfter)).size).toBeGreaterThan(5);
  expect(order.every((m) => m.sendAfter <= w.now().toISOString())).toBe(true);
});

it('[R-NOT-026] the shuffle is a permutation, uses crypto randomness by default, and leaves other fan-outs alone', async () => {
  const people = Array.from({ length: 30 }, (_, i) => `p${i}`);
  const a = shuffled(people);
  expect([...a].sort()).toEqual([...people].sort());
  expect(shuffled(people)).not.toEqual(a);
  expect(shuffled([])).toEqual([]);
  const w = new World();
  const all: JobSpec = {
    ...spec,
    kind: 'weekly_summary',
    eventId: 'wk',
    data: { weekKey: 'wk' },
    audience: 'workers',
    target: ORG,
  };
  await w.run((tx) => startFanOut(tx, ORG, all, w));
  await runFanOut(fan(w));
  expect(new Set(w.outbox().map((m) => m.sendAfter)).size).toBe(1);
});

it('[R-NOT-030] waits, without finishing or queuing anyone, while the audience is not ready', async () => {
  const w = new World();
  await w.run((tx) => startFanOut(tx, ORG, spec, w));
  const wait = { personIds: [], next: null, hold: true as const };
  const hold = {
    ...fan(w),
    audience: { ...w.audience, eligibleWorkers: () => Promise.resolve(wait) },
  };
  expect(await runFanOut(hold)).toEqual({ jobs: 1, pages: 1, failed: 0 });
  expect(w.store.at(JOB)).toMatchObject({ done: false, cursor: null });
  await runFanOut(fan(w));
  expect(w.outbox()).toHaveLength(3);
});

it('refuses a bad organization ID', async () => {
  const w = new World();
  await expect(w.run((tx) => startFanOut(tx, 'a/b', spec, w))).rejects.toThrow('organization');
});
