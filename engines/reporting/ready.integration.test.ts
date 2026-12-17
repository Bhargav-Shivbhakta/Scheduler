import { must } from './testing.must';
import { expect, it } from 'vitest';
import { monthEndReminder, noteSummaryUpdated, runReadyJob } from './index';
import type { ReadyRuntime, ReadySource } from './index';
import { loadReportingEnv } from './policy';
import { ORG, UNIT_PATH, codeOf, makeWorld } from './testing.fakes';
import type { World } from './testing.fakes';

const READY = Date.UTC(2027, 3, 2, 7, 0);

function setup(at = READY) {
  const w = makeWorld();
  w.clock = at;
  w.store.seed(`${UNIT_PATH}/events/e1`, { startsAt: '2027-03-30T17:00:00.000Z' });
  const units = ['u1', 'u2'];
  const source: ReadySource = {
    orgIds: () => Promise.resolve({ ids: [ORG] }),
    unitIds: () => Promise.resolve({ ids: units }),
    eventCount: (unitPath, from, to) =>
      Promise.resolve(
        w.store.paths(`${unitPath}/events/`).filter((p) => {
          const t = Date.parse((w.store.at(p) as { startsAt: string }).startsAt);
          return t >= from && t < to;
        }).length,
      ),
  };
  const runtime: ReadyRuntime = {
    transact: (fn) => w.run((s) => fn(s)),
    snapshot: (fn) => fn(w.store.reader()),
  };
  return { w, source, runtime };
}
const events = (w: World) =>
  w.store
    .paths(`orgs/${ORG}/domainEvents/`)
    .map((p) => ({ id: p.split('/').pop(), ...(must(w.store.at(p)) as object) }));

it('[R-RPT-006] emits one content-free event per unit and part, once', async () => {
  const { w, source, runtime } = setup();
  expect(await runReadyJob(source, runtime, () => new Date(w.clock))).toEqual({
    emitted: 1,
    skipped: 0,
    failed: 0,
  });
  expect(await runReadyJob(source, runtime, () => new Date(w.clock))).toEqual({
    emitted: 0,
    skipped: 1,
    failed: 0,
  });
  const [e] = events(w);
  expect(events(w)).toHaveLength(1);
  expect(e).toMatchObject({
    id: 'rr_2027-W13_2027-03_u1',
    type: 'report.weeklySummaryReady',
    payload: { unitPath: UNIT_PATH, periodPart: { weekKey: '2027-W13', monthKey: '2027-03' } },
  });
  expect(Object.keys((e as unknown as { payload: object }).payload).sort()).toEqual([
    'periodPart',
    'unitPath',
  ]);
  expect(JSON.stringify(e)).not.toMatch(/minutes|hours|name|count|Avery/i);
});

it('[R-RPT-015] sends nothing before the part closes plus 24 hours, and everything at that moment', async () => {
  const early = setup(READY - 1);
  expect(await runReadyJob(early.source, early.runtime, () => new Date(early.w.clock))).toEqual({
    emitted: 0,
    skipped: 0,
    failed: 0,
  });
  expect(events(early.w)).toEqual([]);
  const on = setup(READY);
  expect((await runReadyJob(on.source, on.runtime, () => new Date(on.w.clock))).emitted).toBe(1);
});

it('[R-RPT-015] a missed run is made up within 14 days, and no later', async () => {
  const late = setup(READY + 10 * 86_400_000);
  expect((await runReadyJob(late.source, late.runtime, () => new Date(late.w.clock))).emitted).toBe(
    1,
  );
  const stale = setup(READY + 15 * 86_400_000);
  expect(
    (await runReadyJob(stale.source, stale.runtime, () => new Date(stale.w.clock))).emitted,
  ).toBe(0);
});

it('counts a failure and keeps going', async () => {
  const { w, source, runtime } = setup();
  const broken: ReadySource = { ...source, eventCount: () => Promise.reject(new Error('down')) };
  expect(await runReadyJob(broken, runtime, () => new Date(w.clock))).toEqual({
    emitted: 0,
    skipped: 0,
    failed: 6,
  });
  const noOrg: ReadyRuntime = { ...runtime, snapshot: () => Promise.reject(new Error('down')) };
  expect((await runReadyJob(source, noOrg, () => new Date(w.clock))).failed).toBe(1);
  expect(await codeOf(runReadyJob(source, runtime, () => new Date('x')))).toBe('INVALID_INPUT');
});

it('pages through organizations and units', async () => {
  const { w, source, runtime } = setup();
  const paged: ReadySource = {
    ...source,
    orgIds: (after) =>
      Promise.resolve(after === undefined ? { ids: ['none'], next: 'none' } : { ids: [ORG] }),
    unitIds: (_o, after) =>
      Promise.resolve(after === undefined ? { ids: ['u2'], next: 'u2' } : { ids: ['u1'] }),
  };
  const r = await runReadyJob(paged, runtime, () => new Date(w.clock));
  expect(r.emitted).toBe(1);
  expect(r.failed).toBe(1);
});

const env = async (w: World, extra: object) => {
  w.store.seed(`orgs/${ORG}/policy/current`, {
    softWeeklyMinutes: 1200,
    hardWorkWeeklyMinutes: 1200,
    workweekStartDay: 1,
    ...extra,
  });
  return loadReportingEnv(w.store.reader(), ORG);
};
const apr28 = Date.UTC(2027, 3, 28, 19, 0);

it('[R-RPT-017] is off unless the organization turns it on', async () => {
  const { w, runtime } = setup();
  expect(await monthEndReminder(runtime, ORG, await env(w, {}), apr28)).toBe('off');
});

it('[R-RPT-017] goes out once, two days before the last day, naming the month and the deadline day, with no hours', async () => {
  const { w, runtime } = setup();
  const on = await env(w, { monthEndReminder: true, timesheetDeadlineDay: 2 });
  for (const day of [26, 27, 29, 30])
    expect(await monthEndReminder(runtime, ORG, on, Date.UTC(2027, 3, day, 19))).toBe('off');
  expect(await monthEndReminder(runtime, ORG, on, apr28)).toBe('emitted');
  expect(await monthEndReminder(runtime, ORG, on, apr28 + 3_600_000)).toBe('skipped');
  const [e] = events(w);
  expect(e).toMatchObject({
    id: 'rm_2027-04',
    type: 'report.monthEndReminder',
    payload: { monthKey: '2027-04', deadlineDate: '2027-05-02' },
  });
  expect(JSON.stringify(e)).not.toMatch(/minutes|hours/);
});

it('[R-RPT-017] rejects settings that are not valid', async () => {
  const { w } = setup();
  for (const bad of [
    { payPeriod: 'weekly' },
    { timesheetDeadlineDay: 0 },
    { timesheetDeadlineDay: 29 },
    { timesheetDeadlineDay: 1.5 },
    { approverDeadlineDay: 1 },
    { approverDeadlineDay: 29 },
    { monthEndReminder: 'yes' },
  ]) {
    expect(await codeOf(env(w, bad))).toBe('RECORD_INVALID');
  }
});

it('[R-RPT-015] sends one content-free notice per unit, part and day, and none before the summary is ready', async () => {
  const { w, runtime } = setup();
  const shift = Date.UTC(2027, 2, 30, 17, 0);
  const now = () => new Date(w.clock);
  expect(await noteSummaryUpdated(runtime, UNIT_PATH, shift, now)).toBe('emitted');
  expect(await noteSummaryUpdated(runtime, UNIT_PATH, shift, now)).toBe('skipped');
  expect(events(w)[0]).toMatchObject({
    id: 'ru_2027-W13_2027-03_20270402_u1',
    type: 'report.weeklySummaryUpdated',
    payload: { unitPath: UNIT_PATH },
  });
  const before = setup(READY - 1);
  expect(
    await noteSummaryUpdated(before.runtime, UNIT_PATH, shift, () => new Date(before.w.clock)),
  ).toBe('not-ready');
  expect(await codeOf(noteSummaryUpdated(runtime, 'orgs/o1', shift, now))).toBe('INVALID_INPUT');
});
