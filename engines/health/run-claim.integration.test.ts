import { expect, it } from 'vitest';
import { runDueOrgs, tickOrg } from './run';
import { CHECKS } from './registry';
import { ORG, page, port, setup } from './testing.fakes';

const DATE = '2027-02-02';
const RUN = `orgs/${ORG}/healthRuns/${DATE}`;
const MIN = 60_000;

it('[R-HLT-001] writes a report with zero counts on a night with nothing to fix, and marks unbuilt checks', async () => {
  const t = setup();
  const deps = t.deps([port('H-01', () => Promise.resolve(page({ checked: 4 })))]);
  expect(await tickOrg(ORG, deps)).toBe('run');
  const run = t.store.at(RUN) as {
    status: string;
    checks: Record<string, { state: string; checked: number; fixed: number }>;
  };
  expect(run.status).toBe('finished');
  expect(run.checks['H-01']).toMatchObject({ state: 'ok', checked: 4, fixed: 0, needsPerson: 0 });
  expect(run.checks['H-02']).toMatchObject({ state: 'not_wired' });
  expect(Object.keys(run.checks)).toHaveLength(CHECKS.length);
  expect(t.store.at(`orgs/${ORG}/healthState/last`)).toMatchObject({
    lastSuccessMs: t.store.nowMs,
  });
});

it('[R-HLT-001] a tick before 02:00 does nothing; a second tick after the run does nothing', async () => {
  const t = setup();
  const deps = t.deps([]);
  t.store.nowMs = Date.parse('2027-02-02T09:00:00Z');
  expect(await tickOrg(ORG, deps)).toBe('none');
  t.store.nowMs = Date.parse('2027-02-02T10:00:00Z');
  expect(await tickOrg(ORG, deps)).toBe('run');
  t.store.nowMs += 15 * MIN;
  expect(await tickOrg(ORG, deps)).toBe('none');
});

it('[R-HLT-001] two ticks that race give one run (create-only marker)', async () => {
  const t = setup();
  let runs = 0;
  const deps = t.deps([
    port('H-01', () => {
      runs += 1;
      return Promise.resolve(page());
    }),
  ]);
  const [a, b] = await Promise.allSettled([tickOrg(ORG, deps), tickOrg(ORG, deps)]);
  expect([a.status, b.status].filter((s) => s === 'fulfilled').length).toBeGreaterThanOrEqual(1);
  expect(runs).toBe(1);
});

it('[R-HLT-001] after 06:00 with no run the date is marked missed and ops is alerted once', async () => {
  const t = setup();
  t.store.nowMs = Date.parse('2027-02-02T14:05:00Z');
  expect(await tickOrg(ORG, t.deps([]))).toBe('missed');
  expect(await tickOrg(ORG, t.deps([]))).toBe('none');
  expect(t.logs).toEqual([['health.missed', { orgId: ORG, date: DATE }]]);
});

it('[R-HLT-001] a pending organization is skipped and recorded as skipped_inactive', async () => {
  const t = setup();
  t.store.put(`orgs/${ORG}`, { status: 'pending' });
  expect(await tickOrg(ORG, t.deps([]))).toBe('skipped');
  expect(t.store.at(RUN)).toMatchObject({ status: 'skipped_inactive' });
});

it('[R-HLT-001] a pending organization with no profile yet is left alone without an alert', async () => {
  const t = setup();
  t.store.put(`orgs/${ORG}`, { status: 'pending' });
  t.store.docs.delete(`orgs/${ORG}/public/profile`);
  expect(await tickOrg(ORG, t.deps([]))).toBe('none');
  expect(t.logs).toEqual([]);
});

it('[R-HLT-011] one failing check is recorded as failed and alerted, and the others still run', async () => {
  const t = setup();
  const boom = port('H-01', () => Promise.reject(new Error('Alex Doe at 120 min')));
  const ok = port('H-02', () => Promise.resolve(page({ checked: 2 })));
  await tickOrg(ORG, t.deps([boom, ok]));
  const run = t.store.at(RUN) as { checks: Record<string, { state: string; checked: number }> };
  expect(run.checks['H-01']?.state).toBe('failed');
  expect(run.checks['H-02']).toMatchObject({ state: 'ok', checked: 2 });
  expect(t.logs).toContainEqual(['health.checkFailed', { orgId: ORG, checkId: 'H-01' }]);
  expect(JSON.stringify(t.logs)).not.toContain('Alex');
  expect(t.store.at(`orgs/${ORG}/healthState/last`)).not.toHaveProperty('lastSuccessMs');
});

it('[R-HLT-011] one failing organization never stops the others', async () => {
  const t = setup();
  t.store.put('orgs/o2', { status: 'active' });
  t.store.put('orgs/o2/public/profile', { timezone: 'No/Such' });
  t.store.put('orgs/o3', { status: 'active' });
  t.store.put('orgs/o3/public/profile', { timezone: 'America/Los_Angeles' });
  const orgs = {
    page: (after?: string) =>
      Promise.resolve(after === undefined ? { ids: ['o2', ORG], next: 'x' } : { ids: ['o3'] }),
  };
  const out = await runDueOrgs(t.deps([], { orgs }));
  expect(out).toEqual({ orgs: 3, failed: 1 });
  expect(t.logs).toContainEqual(['health.orgFailed', { orgId: 'o2' }]);
  expect(t.store.at(RUN)).toMatchObject({ status: 'finished' });
  expect(t.store.at('orgs/o3/healthRuns/2027-02-02')).toMatchObject({ status: 'finished' });
});

it('[R-HLT-001] a 23-hour and a 25-hour day lose and repeat nothing: each run covers the time since the last successful start', async () => {
  for (const [first, second] of [
    ['2027-03-13T10:00:00Z', '2027-03-14T10:00:00Z'],
    ['2027-11-06T09:00:00Z', '2027-11-07T10:00:00Z'],
  ] as const) {
    const t = setup();
    const since: number[] = [];
    const check = port('H-01', (ctx) => {
      since.push(ctx.sinceMs);
      return Promise.resolve(page());
    });
    t.store.nowMs = Date.parse(first);
    expect(await tickOrg(ORG, t.deps([check]))).toBe('run');
    t.store.nowMs = Date.parse(second);
    expect(await tickOrg(ORG, t.deps([check]))).toBe('run');
    expect(since).toEqual([0, Date.parse(first)]);
  }
});
