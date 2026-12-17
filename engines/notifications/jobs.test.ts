import { expect, it } from 'vitest';
import { runFanOut, startFanOut, type JobSpec } from './jobs';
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
  expect(await runFanOut(fan(w))).toEqual({ jobs: 1, pages: 1 });
  expect(w.outbox().map((m) => m.recipientId)).toEqual(['pw1', 'pw2', 'pw3']);
  expect(w.store.at(JOB)).toMatchObject({ done: true, cursor: null });
  expect(await runFanOut(fan(w))).toEqual({ jobs: 0, pages: 0 });
});

it('works through pages of 200 and a repeated page queues nothing twice', async () => {
  const w = new World();
  w.workers = Array.from({ length: FAN_OUT_PAGE * 2 + 5 }, (_, i) => `p${i}`);
  await w.run((tx) => startFanOut(tx, ORG, spec, w));
  expect(await runFanOut(fan(w))).toEqual({ jobs: 1, pages: 3 });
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
  expect(await runFanOut(gone)).toEqual({ jobs: 1, pages: 1 });
  expect(w.outbox()).toEqual([]);
});

it('refuses an audience page bigger than asked', async () => {
  const w = new World();
  await w.run((tx) => startFanOut(tx, ORG, spec, w));
  const big = {
    personIds: Array.from({ length: FAN_OUT_PAGE + 1 }, (_, i) => `p${i}`),
    next: null,
  };
  const d = { ...fan(w), audience: { ...w.audience, eligibleWorkers: () => Promise.resolve(big) } };
  await expect(runFanOut(d)).rejects.toThrow('too big');
  expect(w.outbox()).toEqual([]);
});

it('refuses a bad organization ID', async () => {
  const w = new World();
  await expect(w.run((tx) => startFanOut(tx, 'a/b', spec, w))).rejects.toThrow('organization');
});
