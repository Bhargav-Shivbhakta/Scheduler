import { expect, it } from 'vitest';
import { runFanOut } from './jobs';
import { localWeekdayHour, runWeeklySummary } from './weekly';
import { ORG, World } from './testing.ports.fakes';

const TZ = 'America/Los_Angeles';
/** Mon 2027-03-08 15:00 UTC = 07:00 Pacific (PST). */
const MONDAY_7 = Date.UTC(2027, 2, 8, 15, 0);
const weekly = (w: World, tz = TZ, org = ORG) =>
  runWeeklySummary({
    now: w.now,
    log: w.log,
    newId: w.newId,
    run: w.run,
    orgs: { activeOrgs: () => Promise.resolve([{ orgId: org, timeZone: tz }]) },
  });
const fan = (w: World) =>
  runFanOut({
    now: w.now,
    newId: w.newId,
    run: w.run,
    jobs: w.jobs,
    audience: w.audience,
    log: w.log,
  });

it('reads the local weekday and hour', () => {
  expect(localWeekdayHour(new Date(MONDAY_7), TZ)).toEqual({ weekday: 1, hour: 7 });
  expect(localWeekdayHour(new Date(MONDAY_7), 'Asia/Kolkata')).toEqual({ weekday: 1, hour: 20 });
  expect(localWeekdayHour(new Date(Date.UTC(2027, 2, 14, 12)), TZ)).toEqual({
    weekday: 7,
    hour: 5,
  });
  expect(() => localWeekdayHour(new Date(), 'Mars/Base')).toThrow('time zone');
});

it('[R-HRS-014] queues the weekly summary once per worker per week, even if the hourly job repeats', async () => {
  const w = new World();
  w.clock = MONDAY_7;
  expect(await weekly(w)).toEqual([ORG]);
  expect(await weekly(w)).toEqual([]);
  await fan(w);
  w.clock += 30 * 60_000;
  expect(await weekly(w)).toEqual([]);
  await fan(w);
  expect(w.outbox().map((m) => [m.kind, m.eventId, m.unitId])).toEqual([
    ['weekly_summary', '2027-W10', 'org'],
    ['weekly_summary', '2027-W10', 'org'],
    ['weekly_summary', '2027-W10', 'org'],
  ]);
});

it('[R-HRS-014] starts the next week as a new job', async () => {
  const w = new World();
  w.clock = MONDAY_7;
  await weekly(w);
  w.clock = MONDAY_7 + 7 * 86_400_000 - 3_600_000; // clocks go forward on 14 March
  expect(await weekly(w)).toEqual([ORG]);
  expect(w.store.paths(`orgs/${ORG}/notificationJobs/`)).toHaveLength(2);
});

it('only runs on Monday between 07:00 and 07:59 local time', async () => {
  const w = new World();
  for (const t of [MONDAY_7 - 1, MONDAY_7 + 3_600_000, MONDAY_7 + 86_400_000]) {
    w.clock = t;
    expect(await weekly(w)).toEqual([]);
  }
  w.clock = MONDAY_7 + 59 * 60_000;
  expect(await weekly(w)).toEqual([ORG]);
});

it('follows the organization time zone', async () => {
  const w = new World();
  w.clock = MONDAY_7;
  expect(await weekly(w, 'America/New_York')).toEqual([]);
  w.clock = Date.UTC(2027, 2, 8, 12, 0);
  expect(await weekly(w, 'America/New_York')).toEqual([ORG]);
});

it('[R-NOT-027] an organization with a bad time zone is skipped and reported, not fatal', async () => {
  const w = new World();
  expect(await weekly(w, 'Mars/Base')).toEqual([]);
  expect(w.logs.map(([m]) => m)).toEqual(['ops alert: weekly summary failed for one organization']);
});
