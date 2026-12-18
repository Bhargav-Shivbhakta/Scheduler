import { expect, it } from 'vitest';
import { tickOrg } from './run';
import { ORG, UNIT, page, port, setup } from './testing.fakes';
import type { CheckContext } from './ports';
import type { FixInput } from './types';

const DAY = 24 * 3_600_000;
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

const events = (t: ReturnType<typeof setup>) =>
  t.store.list(`orgs/${ORG}/domainEvents`).map((p) => t.store.at(p) as Record<string, unknown>);

it("[R-HLT-010] a fix that changes a value shows in the person's own history and sends one notice", async () => {
  const t = setup();
  await tickOrg(
    ORG,
    t.deps([doFixes(fix({ personId: 'p1', change: { before: '60 min', after: '90 min' } }))]),
  );
  const corrections = t.store.list(`orgs/${ORG}/people/p1/corrections`).map((p) => t.store.at(p));
  expect(corrections).toEqual([
    expect.objectContaining({
      date: '2027-02-02',
      checkId: 'H-04',
      before: '60 min',
      after: '90 min',
    }),
  ]);
  expect(events(t)).toEqual([
    expect.objectContaining({
      type: 'health.recordCorrected',
      payload: { personId: 'p1', runDate: '2027-02-02' },
    }),
  ]);
});

it('[R-HLT-010] two fixes for one person in one run send one notice (L15-1)', async () => {
  const t = setup();
  const a = fix({ personId: 'p1', change: { before: '60 min', after: '90 min' } });
  const b = fix({
    personId: 'p1',
    targetPath: `${UNIT}/slots/b`,
    change: { before: '0 min', after: '30 min' },
  });
  await tickOrg(ORG, t.deps([doFixes(a, b)]));
  expect(events(t)).toHaveLength(1);
  expect(t.store.list(`orgs/${ORG}/people/p1/corrections`)).toHaveLength(2);
});

it('[R-HLT-010] a fix that changes no value of a person sends nothing and writes no correction', async () => {
  const t = setup();
  await tickOrg(
    ORG,
    t.deps([doFixes(fix({}), fix({ personId: 'p1', targetPath: `${UNIT}/slots/b` }))]),
  );
  expect(events(t)).toEqual([]);
  expect(t.store.list(`orgs/${ORG}/people/p1/corrections`)).toEqual([]);
});

it('[R-HLT-010] the next night sends a new notice for a new correction', async () => {
  const t = setup();
  const a = fix({ personId: 'p1', change: { before: '1', after: '2' } });
  await tickOrg(ORG, t.deps([doFixes(a)]));
  t.store.nowMs += DAY;
  await tickOrg(ORG, t.deps([doFixes({ ...a, targetPath: `${UNIT}/slots/z` })]));
  expect(events(t)).toHaveLength(2);
});
