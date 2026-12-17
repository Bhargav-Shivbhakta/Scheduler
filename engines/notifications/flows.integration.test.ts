import { expect, it } from 'vitest';
import { emitEvent, jobsOf } from './drive.fakes';
import { runWeeklySummary } from './weekly';
import { EVENT_PATH, HOUR, member, ORG, SLOT_PATH, START, World } from './testing.ports.fakes';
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
const world = () => {
  const w = new World();
  for (const p of ['pw2', 'pw3', 'ph1', 'pa1']) w.people.set(p, member());
  return w;
};
const to = (w: World) => w.emails.map((e) => e.key).length;
const subjects = (w: World) => [...new Set(w.emails.map((e) => e.subject))];

it('[R-ALR-001] at 72 hours every eligible worker gets an unfilled alert by push and email', async () => {
  const w = world();
  w.clock = START - 72 * HOUR;
  const j = jobsOf(w);
  await j.alerts(cand());
  await j.fanOut();
  const out = await j.sendReleased();
  expect(out).toMatchObject({ sent: 3 });
  expect(w.emails).toHaveLength(3);
  expect(w.pushes).toHaveLength(3);
  expect(w.emails[0]?.text).toContain('2 still needed');
  expect(w.emails[0]?.text).toContain('GMCS 333');
});

it('[R-ALR-002] [R-ALR-005] [R-ALR-011] at 48 hours the alert repeats, and a run an hour later sends no second copy', async () => {
  const w = world();
  const j = jobsOf(w);
  w.clock = START - 72 * HOUR;
  await j.alerts(cand());
  await j.fanOut();
  await j.sendReleased();
  w.clock = START - 48 * HOUR;
  await j.alerts(cand({ alertsSent: [72] }));
  await j.fanOut();
  await j.sendReleased();
  expect(w.emails).toHaveLength(6);
  w.clock += HOUR;
  await j.alerts(cand({ alertsSent: [72] }));
  await j.fanOut();
  expect(await j.sendReleased()).toMatchObject({ due: 0 });
  expect(subjects(w)).toEqual(['Slots still need people: CS 160 final']);
});

it('[R-ALR-004] once the slots are filled no alert goes out', async () => {
  const w = world();
  const j = jobsOf(w);
  w.clock = START - 72 * HOUR;
  await j.alerts(cand({ unfilledSlots: 0 }));
  await j.fanOut();
  expect(await j.sendReleased()).toMatchObject({ due: 0 });
  expect(to(w)).toBe(0);
});

it('the 24 hour alert also reaches the host and the unit admin, who read fixed text', async () => {
  const w = world();
  const j = jobsOf(w);
  w.clock = START - 24 * HOUR;
  await j.alerts(cand({ alertsSent: [72, 48] }));
  await j.fanOut();
  await j.sendReleased();
  expect(subjects(w).sort()).toEqual([
    'A slot is still open',
    'Last day: slots still need people: CS 160 final',
    'Slots are still open',
  ]);
});

it('[R-NOT-003] [R-CLM-001] a locked event opens slots to eligible workers only', async () => {
  const w = world();
  const j = jobsOf(w);
  emitEvent(w, 'ev1', 'event.locked', { path: EVENT_PATH, unitId: 'u1', version: 2 });
  expect(await j.consume('ev1')).toBe('applied');
  await j.fanOut();
  await j.sendReleased();
  expect(w.emails).toHaveLength(3);
  expect(w.emails.every((e) => e.subject === 'Slots are open: CS 160 final')).toBe(true);
  expect(w.pushes).toHaveLength(3);
  expect(
    w
      .outbox()
      .map((m) => m.recipientId)
      .sort(),
  ).toEqual(['pw1', 'pw2', 'pw3']);
});

it('a drop reopens the slot for workers and tells the host only that 1 slot reopened', async () => {
  const w = world();
  const j = jobsOf(w);
  emitEvent(w, 'ev2', 'slot.released', { path: SLOT_PATH, personId: 'pw2', reason: 'dropped' });
  await j.consume('ev2');
  await j.fanOut();
  await j.sendReleased();
  const host = w.emails.filter((e) => e.subject === '1 slot reopened');
  expect(host).toHaveLength(1);
  expect(host[0]?.text).not.toMatch(/pw2|dropped/);
  expect(w.emails.filter((e) => e.subject.startsWith('A slot reopened'))).toHaveLength(3);
});

it('[R-HRS-014] the weekly summary reaches each worker once, however often the hourly job runs', async () => {
  const w = world();
  const j = jobsOf(w);
  w.clock = Date.UTC(2027, 2, 8, 15, 0);
  const orgs = {
    activeOrgs: () => Promise.resolve([{ orgId: ORG, timeZone: 'America/Los_Angeles' }]),
  };
  const weekly = () =>
    runWeeklySummary({ now: w.now, log: w.log, newId: w.newId, run: w.run, orgs });
  for (let i = 0; i < 3; i += 1) {
    await weekly();
    await j.fanOut();
    await j.sendReleased();
    w.clock += 15 * 60_000;
  }
  expect(w.emails).toHaveLength(3);
  expect(w.emails[0]?.subject).toBe('You have an update about your shifts');
  expect(w.emails[0]?.text).toContain('Allocated: 10');
});
