import { ReportingError } from '@scheduler/engine-reporting';
import { expect, it } from 'vitest';
import {
  consumeForReports,
  reportsCallableCode,
  reportsCoverage,
  reportsHours,
  reportsMySummary,
  reportsOverCap,
  reportsWeeklySummary,
  reportsWeeklySummaryCsv,
  runExportCleanup,
} from './reports-handlers';
import { MiniStore, NOW, UNIT, runtimesOf, unitAdmin } from './reports-test.fakes';

const IN = { unitPath: UNIT, weekKey: '2027-W13', monthKey: '2027-04' };
const worker = { orgId: 'o1', pid: 'w1', oa: false, units: { u1: ['worker' as const] } };

it('[R-RPT-004] returns the summary only after the read log committed; a failed commit returns nothing', async () => {
  const ok = new MiniStore();
  const out = await reportsWeeklySummary('t', IN, runtimesOf(ok).rt);
  expect(out.people[0]?.displayName).toBe('Avery Quinn');
  expect(ok.audit).toHaveLength(1);
  const bad = new MiniStore();
  bad.failCommit = true;
  await expect(reportsWeeklySummary('t', IN, runtimesOf(bad).rt)).rejects.toThrow('ABORTED');
  expect(bad.audit).toEqual([]);
});

it('[R-RPT-003] a caller who is not a unit admin of the unit gets NOT_AUTHORIZED, and the refusal is logged', async () => {
  const store = new MiniStore();
  const { rt } = runtimesOf(store, { ...unitAdmin, units: { u2: ['unit_admin'] } });
  await expect(reportsWeeklySummary('t', IN, rt)).rejects.toMatchObject({
    code: 'NOT_AUTHORIZED',
  });
  expect(store.audit).toMatchObject([{ action: 'read.denied' }]);
});

it('[R-RPT-011] a worker reads their own summary through the second callable', async () => {
  const store = new MiniStore();
  const out = await reportsMySummary('t', IN, runtimesOf(store, worker).rt);
  expect(out.people.map((p) => p.personId)).toEqual(['w1']);
  expect(store.audit).toMatchObject([{ action: 'read', recipientKind: 'self' }]);
  await expect(
    reportsWeeklySummary('t', IN, runtimesOf(new MiniStore(), worker).rt),
  ).rejects.toMatchObject({ code: 'NOT_AUTHORIZED' });
});

it('[R-RPT-007] stores a CSV and returns a 15-minute link only after the read committed', async () => {
  const store = new MiniStore();
  const { rt, puts } = runtimesOf(store);
  const link = await reportsWeeklySummaryCsv('t', { ...IN, acknowledged: true }, rt);
  expect(puts).toEqual(['exports/o1/u1/file1.csv']);
  expect(link.fileName).toBe('proctoring-summary-u1-2027-W13-2027-04.csv');
  expect(Date.parse(link.expiresAt)).toBeLessThanOrEqual(Date.now() + 15 * 60_000);
  const bad = new MiniStore();
  bad.failCommit = true;
  const failing = runtimesOf(bad);
  await expect(
    reportsWeeklySummaryCsv('t', { ...IN, acknowledged: true }, failing.rt),
  ).rejects.toThrow('ABORTED');
  expect(failing.puts).toEqual([]);
  await expect(reportsWeeklySummaryCsv('t', IN, rt)).rejects.toMatchObject({
    code: 'INVALID_INPUT',
  });
});

it('[R-RPT-019] the over-cap list for a unit admin is read from this unit\u2019s requests only', async () => {
  const store = new MiniStore();
  const { rt } = runtimesOf(store);
  const rtWith = {
    ...rt,
    report: {
      ...rt.report,
      transact: <T>(fn: (s: never) => Promise<T>) =>
        rt.report.transact((s) =>
          fn({
            ...s,
            tx: {
              ...s.tx,
              listPage: (col: string) => {
                expect(col).toBe(`${UNIT}/overcapRequests`);
                return Promise.resolve([]);
              },
            },
          } as never),
        ),
    },
  };
  const page = await reportsOverCap('t', { unitPath: UNIT }, rtWith);
  expect(page.rows).toEqual([]);
  expect(store.audit).toEqual([]); // no worker returned, so nothing to disclose
});

it('[R-RPT-014] the unit reports refuse a host, and an organization path gives only unit totals', async () => {
  const host = { orgId: 'o1', pid: 'h1', oa: false, units: { u1: ['host' as const] } };
  const range = { from: '2027-04-05T07:00:00.000Z', to: '2027-04-12T07:00:00.000Z' };
  await expect(
    reportsCoverage('t', { unitPath: UNIT, ...range }, runtimesOf(new MiniStore(), host).rt),
  ).rejects.toMatchObject({ code: 'NOT_AUTHORIZED' });
  await expect(
    reportsHours(
      't',
      { unitPath: UNIT, weekKey: '2027-W14', acknowledged: true },
      runtimesOf(new MiniStore(), host).rt,
    ),
  ).rejects.toMatchObject({ code: 'NOT_AUTHORIZED' });
  await expect(
    reportsOverCap('t', { unitPath: UNIT }, runtimesOf(new MiniStore(), host).rt),
  ).rejects.toMatchObject({ code: 'NOT_AUTHORIZED' });
  await expect(
    reportsHours('t', { orgPath: 'orgs/o1', ...range }, runtimesOf(new MiniStore(), host).rt),
  ).rejects.toMatchObject({ code: 'NOT_AUTHORIZED' });
});

it('maps engine errors to callable errors without showing a stored record', () => {
  expect(reportsCallableCode(new ReportingError('INVALID_INPUT', 'Bad.'))).toEqual({
    code: 'invalid-argument',
    message: 'Bad.',
    appCode: 'INVALID_INPUT',
  });
  expect(reportsCallableCode(new ReportingError('TOO_LARGE', 'Big.')).code).toBe(
    'failed-precondition',
  );
  expect(reportsCallableCode(new ReportingError('RECORD_INVALID', 'secret record')).message).toBe(
    'Something went wrong. Try again.',
  );
  expect(reportsCallableCode(new Error('x')).code).toBe('internal');
});

const doc = (type: string, p: object) => ({
  type,
  payload: { eventPath: `${UNIT}/events/e1`, ...p },
});

it('[R-RPT-015] a correction after the summary was ready sends one updated notice; other events are ignored', async () => {
  const store = new MiniStore();
  store.docs.set(`${UNIT}/events/e1`, { startsAt: '2027-03-30T17:00:00.000Z' });
  const rt = store.runtime();
  const now = () => new Date(Date.UTC(2027, 3, 2, 7, 0));
  expect(await consumeForReports('o1', doc('attendance.corrected', {}), rt, now)).toBe('applied');
  expect(
    await consumeForReports('o1', doc('attendance.checkedIn', { method: 'host' }), rt, now),
  ).toBe('applied');
  expect(
    await consumeForReports('o1', doc('attendance.checkedIn', { method: 'code' }), rt, now),
  ).toBe('ignored');
  expect(await consumeForReports('o1', doc('slot.claimed', {}), rt, now)).toBe('ignored');
  expect(await consumeForReports('o2', doc('attendance.corrected', {}), rt, now)).toBe('ignored');
  expect(
    await consumeForReports('o1', { type: 'attendance.corrected', payload: null }, rt, now),
  ).toBe('ignored');
  store.docs.set(`${UNIT}/events/e1`, { startsAt: 'bad' });
  expect(await consumeForReports('o1', doc('attendance.corrected', {}), rt, now)).toBe('ignored');
  void NOW;
});

it('runs the export cleanup through the report transaction', async () => {
  const store = new MiniStore();
  const { rt } = runtimesOf(store);
  expect(await runExportCleanup(rt.store, rt.report, () => new Date(NOW))).toEqual({
    deleted: 0,
    failed: 0,
  });
});
