import { expect, it } from 'vitest';
import { runUnfilledAlerts } from './alerts';
import { runFanOut } from './jobs';
import { EVENT_PATH, HOUR, ORG, START, World } from './testing.ports.fakes';
import type { AlertCandidate } from './ports';

const cand = (over: Partial<AlertCandidate> = {}): AlertCandidate => ({
  path: EVENT_PATH,
  startsAt: new Date(START).toISOString(),
  status: 'locked',
  unfilledSlots: 2,
  alertsSent: [],
  alertHours: [72, 48, 24],
  ...over,
});
const alerts = (w: World, ...c: AlertCandidate[]) => {
  w.candidates = c;
  return runUnfilledAlerts({
    now: w.now,
    newId: w.newId,
    run: w.run,
    source: { candidates: () => Promise.resolve(w.candidates) },
    directory: w.directory,
    log: w.log,
  });
};
const fan = (w: World) =>
  runFanOut({
    now: w.now,
    newId: w.newId,
    run: w.run,
    jobs: w.jobs,
    audience: w.audience,
    log: w.log,
  });
const at = (w: World, hoursBefore: number) => void (w.clock = START - hoursBefore * HOUR);
const kinds = (w: World) => [...new Set(w.outbox().map((m) => m.kind))].sort();
const marks = (w: World) => w.store.paths(`orgs/${ORG}/alertMarks/`);

it('[R-ALR-001] at 72 hours alerts every eligible worker by push and email', async () => {
  const w = new World();
  at(w, 72);
  expect(await alerts(w, cand())).toEqual({ events: 1, failed: 0, started: 1 });
  await fan(w);
  expect(w.outbox()).toHaveLength(3);
  expect(w.outbox().every((m) => m.kind === 'unfilled_72' && m.channels.length === 2)).toBe(true);
  expect(w.outbox().map((m) => m.eventId)).toEqual(['e1', 'e1', 'e1']);
  expect(w.outbox()[0]?.startsAt).toBe(new Date(START).toISOString());
});

it('[R-ALR-002] repeats at 48 hours', async () => {
  const w = new World();
  at(w, 48);
  await alerts(w, cand({ alertsSent: [72] }));
  await fan(w);
  expect(kinds(w)).toEqual(['unfilled_48']);
});

it('the 24 hour alert also tells the host and the unit admin by email only', async () => {
  const w = new World();
  at(w, 24);
  await alerts(w, cand({ alertsSent: [72, 48] }));
  await fan(w);
  expect(kinds(w)).toEqual(['admin_unfilled_24', 'host_unfilled_24', 'unfilled_24']);
  const host = w.outbox().find((m) => m.kind === 'host_unfilled_24');
  expect(host).toMatchObject({ recipientId: 'ph1', channels: ['email'] });
});

it('[R-ALR-001] sends exactly at the threshold and not a minute before', async () => {
  const w = new World();
  w.clock = START - 72 * HOUR - 1;
  expect(await alerts(w, cand())).toEqual({ events: 1, failed: 0, started: 0 });
  w.clock = START - 72 * HOUR;
  expect(await alerts(w, cand())).toEqual({ events: 1, failed: 0, started: 1 });
});

it('[R-ALR-004] sends nothing for a full event, an unlocked one, or one that has started', async () => {
  const w = new World();
  at(w, 60);
  for (const c of [
    cand({ unfilledSlots: 0 }),
    cand({ status: 'scheduled' }),
    cand({ status: 'cancelled' }),
  ])
    expect(await alerts(w, c)).toEqual({ events: 1, failed: 0, started: 0 });
  w.clock = START;
  expect(await alerts(w, cand())).toEqual({ events: 1, failed: 0, started: 0 });
  w.clock = START + HOUR;
  expect(await alerts(w, cand())).toEqual({ events: 1, failed: 0, started: 0 });
  expect(marks(w)).toEqual([]);
});

it('[R-ALR-011] skips a threshold Calendar already marked as passed', async () => {
  const w = new World();
  at(w, 60);
  expect(await alerts(w, cand({ alertsSent: [72] }))).toEqual({ events: 1, failed: 0, started: 0 });
});

it('[R-ALR-005] [R-ALR-011] a repeated run sends each threshold once', async () => {
  const w = new World();
  at(w, 72);
  await alerts(w, cand());
  expect(await alerts(w, cand())).toEqual({ events: 1, failed: 0, started: 0 });
  await fan(w);
  await alerts(w, cand());
  await fan(w);
  expect(w.outbox()).toHaveLength(3);
  expect(marks(w)).toHaveLength(1);
});

it('when thresholds were missed only the latest alerts, and the older ones are marked', async () => {
  const w = new World();
  at(w, 30);
  await alerts(w, cand());
  await fan(w);
  expect(kinds(w)).toEqual(['unfilled_48']);
  expect(marks(w)).toHaveLength(2);
  expect(await alerts(w, cand())).toEqual({ events: 1, failed: 0, started: 0 });
});

it('[R-NOT-027] fails closed on a threshold with no template, a bad start time or too many recipients, and counts it', async () => {
  const w = new World();
  at(w, 60);
  expect(await alerts(w, cand({ alertHours: [96] }))).toMatchObject({ started: 0, failed: 1 });
  expect(await alerts(w, cand({ startsAt: 'soon' }))).toMatchObject({ started: 0, failed: 1 });
  w.hosts = Array.from({ length: 101 }, (_, i) => `h${i}`);
  at(w, 24);
  expect(await alerts(w, cand({ alertsSent: [72, 48] }))).toMatchObject({ failed: 1 });
  expect(w.store.paths(`orgs/${ORG}/notificationJobs/`)).toEqual([]);
  expect(w.logs.filter(([m]) => m.startsWith('ops alert')).length).toBe(3);
});

it('[R-NOT-027] one poisoned event does not stop the alert of the next one', async () => {
  const w = new World();
  at(w, 72);
  const bad = cand({ path: EVENT_PATH.replace('e1', 'bad'), startsAt: 'soon' });
  const good = cand({ path: EVENT_PATH.replace('e1', 'good') });
  expect(await alerts(w, bad, good)).toMatchObject({ events: 2, started: 1, failed: 1 });
});

it('[R-ALR-011] records each send in a create-only mark that a second create cannot overwrite', async () => {
  const w = new World();
  at(w, 72);
  await alerts(w, cand());
  const [mark] = marks(w);
  expect(w.store.at(mark as string)).toMatchObject({ path: EVENT_PATH, threshold: 72, sent: true });
  await expect(
    w.run((tx) => {
      tx.create(mark as string, { threshold: 72 });
      return Promise.resolve();
    }),
  ).rejects.toThrow('ALREADY_EXISTS');
});

it('[R-ALR-011] a later threshold works when Calendar did not mark the earlier one; its own mark stays', async () => {
  const w = new World();
  at(w, 72);
  await alerts(w, cand());
  const first = w.store.at(`orgs/${ORG}/alertMarks/e1_t72`);
  at(w, 48);
  expect(await alerts(w, cand())).toEqual({ events: 1, failed: 0, started: 1 });
  expect(w.store.at(`orgs/${ORG}/alertMarks/e1_t72`)).toEqual(first);
  expect(w.store.at(`orgs/${ORG}/alertMarks/e1_t48`)).toMatchObject({ threshold: 48, sent: true });
});
