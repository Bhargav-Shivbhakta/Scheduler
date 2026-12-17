import { expect, it } from 'vitest';
import { runFanOut, startFanOut, type JobSpec } from './jobs';
import { EVENT_PATH, ORG, World } from './testing.ports.fakes';

const FAIL = new Error('down');
const spec: JobSpec = {
  kind: 'slots_open',
  eventId: 'e1',
  unitId: 'u1',
  data: { path: EVENT_PATH },
  startsAt: null,
  audience: 'eligible',
  target: EVENT_PATH,
};
const fan = (w: World) => ({
  now: w.now,
  newId: w.newId,
  run: w.run,
  jobs: w.jobs,
  audience: w.audience,
  log: w.log,
});

it('[R-NOT-027] a job that vanishes while its failure is being recorded is ignored', async () => {
  const w = new World();
  await w.run((tx) =>
    startFanOut(tx, ORG, { ...spec, eventId: 'bad1', target: 'orgs/orgA/units/u1/events/bad' }, w),
  );
  const audience = {
    ...w.audience,
    eligibleWorkers: () => {
      w.store.docs.delete(`orgs/${ORG}/notificationJobs/bad1_slots_open`);
      return Promise.reject(FAIL);
    },
  };
  expect(await runFanOut({ ...fan(w), audience })).toMatchObject({ failed: 1 });
  expect(w.logs.map((l) => l[0])).not.toContain('fan-out failure not recorded');
});
