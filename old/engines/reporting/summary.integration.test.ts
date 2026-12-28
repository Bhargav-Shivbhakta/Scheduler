import { expect, it } from 'vitest';
import { unwrapRead } from './index';
import { must } from './testing.must';
import {
  COPY,
  ORG,
  OTHER_UNIT_PATH,
  UNIT_PATH,
  admin,
  codeOf,
  ctxOf,
  fact,
  fakeSource,
  makeWorld,
} from './testing.fakes';
import { IN, at, facts, run } from './testing.summary';
import { weeklySummary } from './index';

it('[R-RPT-001] groups workers who have a shift in the part, with part and month-to-date subtotals', async () => {
  const { out, source } = run(admin(), IN);
  const s = unwrapRead(await out);
  expect(s.people.map((p) => p.personId)).toEqual(['w1', 'w2']);
  const w1 = must(s.people[0]);
  expect(w1.rows).toHaveLength(2);
  // The no-check-in shift carries no minutes (R-CHK-044, P-52): only the checked-in shift counts.
  expect(w1.part).toEqual({ shifts: 2, scheduledMinutes: 150, checkedInMinutes: 150 });
  expect(w1.month).toMatchObject({ shifts: 2, monthKey: '2027-04', monthClosed: false });
  expect(s.startDate).toBe('2027-04-01');
  expect(source.calls[0]?.who).toBe('unit');
  expect(s.readyAt).toBe('2027-04-06T07:00:00.000Z');
});

it('[R-RPT-003] refuses a unit admin of another unit, a host and a worker, and logs each refusal', async () => {
  const other = { ...IN, unitPath: OTHER_UNIT_PATH };
  for (const ctx of [admin(), ctxOf('h1', 'host'), ctxOf('w1', 'worker')]) {
    const target = ctx.units['u1']?.includes('unit_admin') ? other : IN;
    const { out, source, w } = run(ctx, target);
    const r = await out;
    expect(r.ok).toBe(false);
    expect(await codeOf(Promise.resolve().then(() => unwrapRead(r)))).toBe('NOT_AUTHORIZED');
    expect(source.calls).toEqual([]);
    expect(w.audit().map((e) => [e['action'], e['actorId']])).toEqual([['read.denied', ctx.pid]]);
  }
});

it('[R-RPT-003] refuses a caller from another organization', async () => {
  const stranger = { orgId: 'o9', pid: 'x1', oa: false, units: { u1: ['unit_admin' as const] } };
  const { out, w } = run(stranger, IN);
  expect((await out).ok).toBe(false);
  expect(w.store.paths('orgs/o9/audit/')).toHaveLength(1);
  expect(w.audit()).toEqual([]);
});

it('[R-RPT-014] refuses an organization admin without a unit role, and a platform owner', async () => {
  const { out, source } = run({ orgId: ORG, pid: 'oa1', oa: true, units: {} }, IN);
  const r = await out;
  expect(r.ok).toBe(false);
  expect(source.calls).toEqual([]);
  const owner = run({ uid: 'platform-owner' }, IN);
  expect(await codeOf(owner.out)).toBe('INVALID_INPUT');
  expect(owner.source.calls).toEqual([]);
});

it('[R-RPT-004] writes the read log in the same commit, and a failed log fails the read', async () => {
  const ok = run(admin(), IN);
  await ok.out;
  expect(ok.w.audit()).toHaveLength(1);
  const bad = run(admin(), IN);
  bad.w.store.failCreate = (p) => p.includes('/audit/');
  expect(await codeOf(bad.out)).toBe('UNTYPED');
  expect(bad.w.audit()).toEqual([]);
});

it('[R-RPT-013] logs a timesheet_review disclosure naming everyone returned', async () => {
  const { out, w } = run(admin(), IN);
  await out;
  const e = must(w.audit()[0]);
  expect(e).toMatchObject({
    action: 'read',
    actorId: 'a1',
    recipient: 'a1',
    recipientKind: 'school_official',
    basis: 'legitimate_educational_interest',
    purpose: 'timesheet_review',
    subjectIds: ['w1', 'w2'],
    categories: ['hours', 'attendance'],
  });
  expect(String(e['target'])).toBe(`${UNIT_PATH}/summaries/2027-W13_2027-04`);
});

it('[R-RPT-013] a summary that names nobody logs a plain entry with no subjects', async () => {
  const { out, w } = run(admin(), IN, []);
  expect(unwrapRead(await out).people).toEqual([]);
  const e = must(w.audit()[0]);
  expect(e['action']).toBe('report.read');
  expect(e['subjectIds']).toBeUndefined();
  expect(e['after']).toEqual({ kind: 'weeklySummary', period: '2027-W13_2027-04' });
});

it('[R-RPT-005] never shows another unit\u2019s shifts, totals, names or IDs', async () => {
  const other = fact({
    personId: 'w1',
    eventId: 'e9',
    slotPath: `${OTHER_UNIT_PATH}/events/e9/slots/s1`,
    startsAt: at(2, 20),
    creditMinutes: 600,
  });
  const only2 = fact({
    personId: 'w3',
    eventId: 'e8',
    slotPath: `${OTHER_UNIT_PATH}/events/e8/slots/s1`,
    startsAt: at(2, 21),
  });
  const w = makeWorld();
  const source = fakeSource({ [UNIT_PATH]: facts(), [OTHER_UNIT_PATH]: [other, only2] });
  const s = unwrapRead(await w.run((sc) => weeklySummary(admin(), IN, sc, { source, copy: COPY })));
  const json = JSON.stringify(s);
  expect(json).not.toMatch(/u2|Chemistry|e9|e8|Casey/);
  expect(s.people.map((p) => p.part.scheduledMinutes)).toEqual([150, 150]);
  expect(s.people[0]?.totalsLabel).toBe('in Computer Science only');
  expect(source.calls.every((c) => c.unitPath === UNIT_PATH)).toBe(true);
});
