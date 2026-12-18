import { expect, it } from 'vitest';
import { tickOrg } from './run';
import { ORG, UNIT, page, port, setup } from './testing.fakes';
import type { CheckContext } from './ports';
import type { CheckId, FixInput } from './types';

const DATE = '2027-02-02';
const RUN = `orgs/${ORG}/healthRuns/${DATE}`;
const MIN = 60_000;
const DAY = 24 * 3_600_000;

const fixInput = (over: Partial<FixInput> = {}): FixInput => ({
  checkId: 'H-01',
  targetPath: `${UNIT}/events/e1/slots/s1`,
  category: 'bookings',
  ...over,
});

const fixer = (id: CheckId, inputs: () => FixInput[]) =>
  port(id, async (ctx: CheckContext) => {
    for (const input of inputs())
      await ctx.transact((s) => ctx.recordFix(s, { ...input, checkId: id }));
    return page({ checked: 3 });
  });

it('[R-HLT-002] a fix is counted once, audited with cause and before and after, and a second run changes nothing', async () => {
  const t = setup();
  let seeded = true;
  const change = { before: '60 min', after: '90 min' };
  const seed = fixInput({ personId: 'p1', category: 'hours', change });
  const check = fixer('H-04', () => (seeded ? [seed] : []));
  await tickOrg(ORG, t.deps([check]));
  seeded = false;
  const run = t.store.at(RUN) as {
    fixedBy: Record<string, number>;
    fixAuditIds: string[];
    checks: Record<string, { fixed: number }>;
  };
  expect(run.checks['H-04']?.fixed).toBe(1);
  expect(run.fixAuditIds).toHaveLength(1);
  const audit = t.store.at(`orgs/${ORG}/audit/${run.fixAuditIds[0]}`);
  expect(audit).toMatchObject({
    actorId: 'system',
    action: 'health.fixed',
    reason: 'health.H-04',
    before: { value: '60 min' },
    after: { value: '90 min' },
  });
  t.store.nowMs += DAY;
  await tickOrg(ORG, t.deps([check]));
  const second = t.store.at('orgs/o1/healthRuns/2027-02-03') as {
    checks: Record<string, { fixed: number }>;
    fixAuditIds: string[];
  };
  expect(second.checks['H-04']?.fixed).toBe(0);
  expect(second.fixAuditIds).toEqual([]);
});

it('[R-HLT-011] a poisoned item does not stop the rest: its fix aborts alone and the next one is applied', async () => {
  const t = setup();
  const check = port('H-01', async (ctx) => {
    await ctx.transact((s) => ctx.recordFix(s, fixInput({ targetPath: `${UNIT}/slots/a` })));
    await ctx
      .transact(async (s) => {
        await ctx.recordFix(s, fixInput({ targetPath: `${UNIT}/slots/b` }));
        throw new Error('poisoned');
      })
      .catch(() => undefined);
    await ctx.transact((s) => ctx.recordFix(s, fixInput({ targetPath: `${UNIT}/slots/c` })));
    return page({ checked: 3, failed: 1 });
  });
  await tickOrg(ORG, t.deps([check]));
  expect(t.store.at(RUN)).toMatchObject({
    fixedBy: { 'H-01': 2 },
    checks: { 'H-01': { failed: 1, fixed: 2 } },
  });
});

it('[R-HLT-002] recordFix outside ctx.transact is refused', async () => {
  const t = setup();
  const check = port('H-01', (ctx) => ctx.recordFix({} as never, fixInput()).then(() => page()));
  await tickOrg(ORG, t.deps([check]));
  expect(t.logs).toContainEqual(['health.checkFailed', { orgId: ORG, checkId: 'H-01' }]);
});

it('[R-HLT-011] a crash mid-run is resumed after the lease and reports the whole outcome', async () => {
  const t = setup();
  const a = fixer('H-01', () => [fixInput()]);
  let bRuns = 0;
  const b = port('H-02', () => {
    bRuns += 1;
    return Promise.resolve(page({ checked: 5 }));
  });
  await tickOrg(ORG, t.deps([a, b]));
  const done = t.store.at(RUN) as Record<string, unknown>;
  // Rewind the finished run to "crashed after H-01": H-01 reported, the rest not, still running.
  const checks = { 'H-01': (done['checks'] as Record<string, unknown>)['H-01'] };
  t.store.put(RUN, { ...done, status: 'running', checks, leaseUntilMs: t.store.nowMs - 1 });
  delete (done as Record<string, unknown>)['finishedAt'];
  t.store.put(RUN, { ...(t.store.at(RUN) as object), finishedAt: undefined });
  t.store.nowMs += MIN;
  expect(await tickOrg(ORG, t.deps([a, b]))).toBe('run');
  const run = t.store.at(RUN) as {
    status: string;
    checks: Record<string, { fixed: number; checked: number }>;
  };
  expect(run.status).toBe('finished');
  expect(run.checks['H-01']?.fixed).toBe(1);
  expect(run.checks['H-02']?.checked).toBe(5);
  expect(bRuns).toBe(2);
});

it('[R-HLT-011] a live lease is left alone: a tick during a running run does not start a second', async () => {
  const t = setup();
  let inner: Promise<unknown> | undefined;
  const check = port('H-01', async () => {
    inner = tickOrg(ORG, t.deps([]));
    return page();
  });
  await tickOrg(ORG, t.deps([check]));
  expect(await inner).toBe('none');
});
