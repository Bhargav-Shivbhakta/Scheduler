import { expect, it } from 'vitest';
import { tickOrg } from './run';
import { ORG, UNIT, finding, page, port, setup } from './testing.fakes';
import type { CheckContext } from './ports';
import type { FixInput } from './types';

const DAY = 24 * 3_600_000;
const RUN = `orgs/${ORG}/healthRuns/2027-02-02`;

const fix = (over: Partial<FixInput>): FixInput => ({
  checkId: 'H-04',
  targetPath: `${UNIT}/slots/a`,
  category: 'hours',
  ...over,
});

const doFixes = (...inputs: FixInput[]) =>
  port('H-04', async (ctx: CheckContext) => {
    for (const i of inputs) await ctx.transact((s) => ctx.recordFix(s, i));
    return page({ checked: inputs.length });
  });

const deleter = (id: 'H-08' | 'H-21' | 'H-07') =>
  port(id, () => Promise.resolve(page({ checked: 2 })));

it('[R-HLT-006] an unreadable hold stops every deleting check for the org and sends one ops alert', async () => {
  const t = setup();
  const deps = t.deps(
    [
      deleter('H-07'),
      deleter('H-08'),
      deleter('H-21'),
      port('H-01', () => Promise.resolve(page({ checked: 1 }))),
    ],
    {
      holdsReadable: () => Promise.reject(new Error('hold store down')),
    },
  );
  await tickOrg(ORG, deps);
  const run = t.store.at(RUN) as { checks: Record<string, { state: string }> };
  expect(['H-07', 'H-08', 'H-21'].map((id) => run.checks[id]?.state)).toEqual([
    'skipped_holds',
    'skipped_holds',
    'skipped_holds',
  ]);
  expect(run.checks['H-01']?.state).toBe('ok');
  expect(t.logs.filter(([m]) => m === 'health.holdsUnreadable')).toEqual([
    ['health.holdsUnreadable', { orgId: ORG }],
  ]);
});

it('[R-HLT-006] with readable holds the deleting checks run', async () => {
  const t = setup();
  await tickOrg(ORG, t.deps([deleter('H-08')]));
  expect(
    (t.store.at(RUN) as { checks: Record<string, { state: string }> }).checks['H-08']?.state,
  ).toBe('ok');
});

it('[R-HLT-006] the check tells a deleting adapter whether holds are readable', async () => {
  const t = setup();
  const seen: boolean[] = [];
  const p = port('H-01', (ctx) => {
    seen.push(ctx.holdsReadable);
    return Promise.resolve(page());
  });
  await tickOrg(ORG, t.deps([p]));
  expect(seen).toEqual([true]);
});

const DENY = [/@/, /Alex/, /p1/, /\bmin\b/, /\d+ ?minutes/];

it('[R-HLT-008] the run report, the alerts and the logs hold no person ID, email or minutes', async () => {
  const t = setup();
  const a = fix({ personId: 'p1', change: { before: '60 min', after: '90 min' } });
  const need = port('H-13', () =>
    Promise.resolve(page({ needs: [finding({ subjectIds: ['p1'] })] })),
  );
  await tickOrg(ORG, t.deps([doFixes(a), need]));
  t.store.nowMs += DAY;
  await tickOrg(ORG, t.deps([doFixes(a), need]));
  const reports = [...t.store.docs.entries()].filter(([k]) => /healthRuns\/[0-9-]+$/.test(k));
  expect(reports.length).toBe(2);
  for (const [, doc] of reports) for (const re of DENY) expect(JSON.stringify(doc)).not.toMatch(re);
  for (const re of DENY) expect(JSON.stringify(t.logs)).not.toMatch(re);
  const fixes = [...t.store.docs.entries()].filter(
    ([k]) => k.includes('/healthFixes/') || k.includes('/healthNights/'),
  );
  expect(fixes.length).toBeGreaterThan(0);
  for (const [, doc] of fixes) for (const re of DENY) expect(JSON.stringify(doc)).not.toMatch(re);
});

it('[R-HLT-002] fixes made by an existing sweeper are counted in the report with one audit entry, and count as a night', async () => {
  const t = setup();
  const swept = port('H-09', async (ctx) => {
    await ctx.transact((s) => ctx.recordSweep(s, 'H-09', 3));
    await ctx.transact((s) => ctx.recordSweep(s, 'H-09', 0));
    return page({ checked: 4 });
  });
  await tickOrg(ORG, t.deps([swept]));
  const run = t.store.at(RUN) as {
    checks: Record<string, { fixed: number }>;
    fixAuditIds: string[];
  };
  expect(run.checks['H-09']?.fixed).toBe(3);
  expect(run.fixAuditIds).toHaveLength(1);
  expect(t.store.at(`orgs/${ORG}/audit/${run.fixAuditIds[0]}`)).toMatchObject({
    action: 'health.swept',
    reason: 'health.H-09',
    after: { checkId: 'H-09', count: 3 },
  });
});

it('[R-HLT-002] recordSweep outside ctx.transact is refused', async () => {
  const t = setup();
  await tickOrg(
    ORG,
    t.deps([port('H-09', (ctx) => ctx.recordSweep({} as never, 'H-09', 1).then(() => page()))]),
  );
  expect(t.logs).toContainEqual(['health.checkFailed', { orgId: ORG, checkId: 'H-09' }]);
});

it('[R-HLT-011] a check that always has a next page stops at 50 pages and reports truncated; two nights in a row alert', async () => {
  const t = setup();
  let pages = 0;
  const endless = port('H-01', () => {
    pages += 1;
    return Promise.resolve(page({ checked: 1, next: `c${pages}` }));
  });
  await tickOrg(ORG, t.deps([endless]));
  expect(pages).toBe(50);
  expect(
    (t.store.at(RUN) as { checks: Record<string, { truncated: boolean; checked: number }> }).checks[
      'H-01'
    ],
  ).toMatchObject({ truncated: true, checked: 50 });
  expect(t.logs.filter(([m]) => m === 'health.truncated')).toEqual([]);
  t.store.nowMs += DAY;
  await tickOrg(ORG, t.deps([endless]));
  expect(t.logs).toContainEqual(['health.truncated', { orgId: ORG, checkId: 'H-01', nights: 2 }]);
});

it('[R-HLT-011] a run past 50 minutes stops at a page boundary and reports truncated', async () => {
  const t = setup();
  const slow = port('H-01', () => {
    t.store.nowMs += 51 * 60_000;
    return Promise.resolve(page({ checked: 1, next: 'more' }));
  });
  await tickOrg(ORG, t.deps([slow, port('H-02', () => Promise.resolve(page({ checked: 9 })))]));
  const run = t.store.at(RUN) as {
    checks: Record<string, { truncated: boolean; state: string; checked: number }>;
  };
  expect(run.checks['H-01']).toMatchObject({ truncated: true, checked: 1 });
  expect(run.checks['H-02']).toMatchObject({ truncated: true, checked: 0 });
});

it('[R-HLT-011] a truncated check resolves no item (an unseen item is not a cleared one)', async () => {
  const t = setup();
  await tickOrg(ORG, t.deps([port('H-13', () => Promise.resolve(page({ needs: [finding()] })))]));
  t.store.nowMs += DAY;
  const loop = port(
    'H-13',
    (() => {
      let n = 0;
      return () => {
        n += 1;
        return Promise.resolve(page({ next: n < 60 ? `c${n}` : undefined }));
      };
    })(),
  );
  await tickOrg(ORG, t.deps([loop]));
  const items = t.store.list(`${UNIT}/attention`).map((p) => t.store.at(p));
  expect(items[0]).toMatchObject({ status: 'open' });
});
