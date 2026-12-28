import { expect, it } from 'vitest';
import { hoursMine, OTHER_DEPARTMENT } from './api-hours';
import { ledgerOf, makeApi, slotPath } from './api-world.fakes';
import type { ApiWorld } from './api-world.fakes';

const mine = (w: ApiWorld, data: unknown = {}) => hoursMine('tok', data, w.rt);
const failure = async (p: Promise<unknown>) => {
  try {
    await p;
  } catch (e) {
    return e as { code: string; message: string };
  }
  throw new Error('expected failure');
};
const at = (y: number, m: number, d: number, h = 18) => Date.UTC(y, m - 1, d, h, 0);
const auditsOf = (w: ApiWorld) =>
  w.store.paths('orgs/o1/audit/').map((p) => w.store.at(p) as Record<string, unknown>);
const hoursBetween = (a: string, b: string) => (Date.parse(b) - Date.parse(a)) / 3_600_000;

it('[R-API-004] hours.mine weeks: offers last week, this week and the next two, in the organization zone', async () => {
  const w = makeApi();
  w.clock = at(2027, 3, 7); // Sunday 10:00 PST
  const out = await mine(w);
  expect(out.weeks.map((x) => x.weekKey)).toEqual(['2027-W08', '2027-W09', '2027-W10', '2027-W11']);
  expect(out.current).toBe('2027-W09');
  expect(out.weekKey).toBe('2027-W09');
  expect(out.weekStart).toBe('2027-03-01T08:00:00.000Z');
});

it('[R-API-004] hours.mine weeks: answers each of the four weeks', async () => {
  const w = makeApi();
  w.clock = at(2027, 3, 7);
  for (const weekKey of ['2027-W08', '2027-W09', '2027-W10', '2027-W11'])
    expect((await mine(w, { weekKey })).weekKey).toBe(weekKey);
});

it('[R-API-004] hours.mine weeks: refuses a fifth week, a bad key and extra fields, and logs the refused week', async () => {
  const w = makeApi();
  w.clock = at(2027, 3, 7);
  for (const bad of [{ weekKey: '2027-W12' }, { weekKey: 'x' }, { weekKey: 5 }, { other: 1 }]) {
    const e = await failure(mine(w, bad));
    expect(e.code).toBe('INVALID_INPUT');
  }
  expect(auditsOf(w).some((a) => a['action'] === 'read.denied')).toBe(true);
});

it('[R-API-004] hours.mine weeks: a week that spans the spring DST change is 167 hours, autumn 169', async () => {
  const spring = makeApi();
  spring.clock = at(2027, 3, 7);
  const s = await mine(spring, { weekKey: '2027-W10' });
  expect(hoursBetween(s.weekStart, s.weekEnd)).toBe(167);
  const autumn = makeApi();
  autumn.clock = at(2026, 11, 1);
  const a = await mine(autumn, { weekKey: '2026-W45' });
  expect(a.weekStart).toBe('2026-11-02T08:00:00.000Z');
  expect(hoursBetween(a.weekStart, a.weekEnd)).toBe(168);
  const fall = await mine(autumn, { weekKey: '2026-W44' });
  expect(hoursBetween(fall.weekStart, fall.weekEnd)).toBe(169);
});

it('[R-API-004] hours.mine weeks: crosses the year with ISO week 53', async () => {
  const w = makeApi();
  w.clock = at(2026, 12, 30);
  const out = await mine(w);
  expect(out.weeks.map((x) => x.weekKey)).toEqual(['2026-W52', '2026-W53', '2027-W01', '2027-W02']);
  expect(out.current).toBe('2026-W53');
});

it('[R-API-004] hours.mine weeks: uses the zone of the organization (Asia/Kolkata), not the browser', async () => {
  const w = makeApi();
  w.store.seed('orgs/o1/public/profile', { name: 'Org', timezone: 'Asia/Kolkata' });
  w.clock = at(2027, 3, 7, 20); // Monday 01:30 in Kolkata
  const out = await mine(w);
  expect(out.weekKey).toBe('2027-W10');
  expect(out.weekStart).toBe('2027-03-07T18:30:00.000Z');
});

it('[R-API-004] hours.mine weeks: moves to the next week at local midnight, not at UTC midnight', async () => {
  const w = makeApi();
  w.clock = Date.UTC(2027, 2, 8, 7, 59); // 23:59 PST Sunday
  expect((await mine(w)).current).toBe('2027-W09');
  w.clock = Date.UTC(2027, 2, 8, 8, 0); // 00:00 PST Monday
  expect((await mine(w)).current).toBe('2027-W10');
});

it('[R-API-005] hours.mine numbers and audit: an empty week is zero with the unit limit shown, and the read is audited as self', async () => {
  const w = makeApi();
  w.clock = at(2027, 3, 7);
  const out = await mine(w);
  expect(out).toMatchObject({ allocatedMinutes: 0, proctoringMinutes: 0, units: [] });
  expect(out.limitMinutes).toBe(1200);
  const reads = auditsOf(w);
  expect(reads).toHaveLength(1);
  expect(JSON.stringify(reads[0])).toContain('self');
});

it('[R-API-005] hours.mine numbers and audit: shows the own units by name and a left unit only as Other department', async () => {
  const w = makeApi();
  w.clock = at(2027, 3, 7);
  w.store.seed(ledgerOf('w1', '2027-W09'), {
    allocatedByUnit: { u1: 600, u9: 120 },
    workMinutes: 150,
    entries: [
      { slotPath: slotPath(1), unitId: 'u1', minutes: 90 },
      { slotPath: 'orgs/o1/units/u9/events/e9/slots/s1', unitId: 'u9', minutes: 60 },
    ],
    version: 1,
  });
  const out = await mine(w);
  expect(out.allocatedMinutes).toBe(720);
  expect(out.proctoringMinutes).toBe(150);
  const names = out.units.map((u) => u.unit.name).sort();
  expect(names).toEqual(['Computer Science', OTHER_DEPARTMENT]);
  expect(JSON.stringify(out)).not.toContain('u9');
});

it('[R-API-005] hours.mine numbers and audit: every call is one audit entry, and nobody reads another person’s week', async () => {
  const w = makeApi();
  w.clock = at(2027, 3, 7);
  w.store.seed(ledgerOf('w2', '2027-W09'), {
    allocatedByUnit: { u1: 300 },
    workMinutes: 0,
    entries: [],
    version: 1,
  });
  await mine(w);
  await mine(w);
  expect(auditsOf(w)).toHaveLength(2);
  expect((await mine(w)).allocatedMinutes).toBe(0);
});

it('[R-API-011] read rate limit: allows 60 reads a minute per person, then waits, per person and per window', async () => {
  const w = makeApi();
  w.clock = at(2027, 3, 7);
  for (let i = 0; i < 60; i += 1) await mine(w);
  const e = (await failure(mine(w))) as { code: string; details?: Record<string, number> };
  expect(e.code).toBe('RATE_LIMITED');
  expect(e.details?.['retryAfterMs']).toBeGreaterThanOrEqual(1000);
  w.as('w2');
  await expect(mine(w)).resolves.toBeDefined();
  w.as('w1');
  w.clock += 61_000;
  await expect(mine(w)).resolves.toBeDefined();
});

it('[R-API-011] read rate limit: fails closed on a damaged counter record', async () => {
  const w = makeApi();
  w.store.seed('orgs/o1/people/w1/readRate/current', { attempts: 'x' });
  expect((await failure(mine(w))).code).toBe('RECORD_INVALID');
});

it('[R-API-011] signed-out hours.mine: is refused and writes nothing', async () => {
  const w = makeApi();
  w.ctx = null;
  expect((await failure(mine(w))).code).toBe('SESSION_EXPIRED');
  expect(w.store.commits).toHaveLength(0);
});
