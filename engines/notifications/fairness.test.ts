import { expect, it } from 'vitest';
import { jobsOf } from './drive.fakes';
import { runFanOut, startFanOut, type JobSpec } from './jobs';
import { EVENT_PATH, member, ORG, World } from './testing.ports.fakes';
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

/** A unit of 450 workers: three pages of 200, 200 and 50. */
function bigUnit() {
  const w = new World();
  w.workers = Array.from(
    { length: 2 * FAN_OUT_PAGE + 50 },
    (_, i) => `pw${String(i).padStart(4, '0')}`,
  );
  for (const p of w.workers) w.people.set(p, member());
  return w;
}

it('[R-NOT-026] no message of a fan-out is sent until every page is queued, then all go together', async () => {
  const w = bigUnit();
  const j = jobsOf(w);
  await w.run((tx) => startFanOut(tx, ORG, spec, w));
  let sentBeforeLastPage = -1;
  const run: typeof w.run = async (fn) => {
    const out = await w.run(fn);
    const job = w.store.at<{ done: boolean }>(`orgs/${ORG}/notificationJobs/e1_slots_open`);
    if (job?.done === false && sentBeforeLastPage < 0) {
      // Between pages the sender runs on its own: queued messages must not go out yet.
      for (let i = 0; i < 5; i += 1) await j.send();
      sentBeforeLastPage = w.emails.length + w.pushes.length;
    }
    return out;
  };
  await runFanOut({
    now: w.now,
    newId: w.newId,
    run,
    jobs: w.jobs,
    audience: w.audience,
    log: w.log,
  });
  expect(sentBeforeLastPage).toBe(0);
  expect(w.outbox()).toHaveLength(450);
  const job = w.store.at<{ done: boolean; releasedAt?: string }>(
    `orgs/${ORG}/notificationJobs/e1_slots_open`,
  );
  expect(job).toMatchObject({ done: true, releasedAt: w.now().toISOString() });
  w.clock += 31_000; // the messages that waited look again after 30 seconds
  for (let i = 0; i < 30; i += 1) await j.send();
  expect(w.emails).toHaveLength(450);
});

it('[R-NOT-026] a fan-out that is parked releases what it queued, and a vanished job holds nothing back', async () => {
  const w = bigUnit();
  const j = jobsOf(w);
  await w.run((tx) => startFanOut(tx, ORG, spec, w));
  await j.fanOut();
  w.store.docs.delete(`orgs/${ORG}/notificationJobs/e1_slots_open`);
  for (let i = 0; i < 30; i += 1) await j.send();
  expect(w.emails).toHaveLength(450);
});
