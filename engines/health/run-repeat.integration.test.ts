import { expect, it } from 'vitest';
import { tickOrg } from './run';
import { ORG, UNIT, page, port, setup } from './testing.fakes';
import type { CheckContext } from './ports';
import type { CheckId, FixInput } from './types';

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

const target = fixInput();
const nights = async (t: ReturnType<typeof setup>, days: number[]) => {
  for (const d of days) {
    t.store.nowMs = Date.parse('2027-02-02T10:00:00Z') + d * DAY;
    await tickOrg(ORG, t.deps([fixer('H-01', () => [target])]));
  }
};

it('[R-HLT-009] a second fix of the same target within 7 days raises health.repeatFix', async () => {
  const t = setup();
  await nights(t, [0]);
  expect(t.logs.filter(([m]) => m === 'health.repeatFix')).toEqual([]);
  await nights(t, [3]);
  expect(t.logs).toContainEqual(['health.repeatFix', { orgId: ORG, checkId: 'H-01', count: 2 }]);
});

it('[R-HLT-009] a fix on day 8 is not a repeat', async () => {
  const t = setup();
  await nights(t, [0, 8]);
  expect(t.logs.filter(([m]) => m === 'health.repeatFix')).toEqual([]);
});

it('[R-HLT-009] the same check fixing anything on 3 of 7 nights raises health.repeatCheck', async () => {
  const t = setup();
  for (const [i, d] of [0, 1, 2].entries()) {
    t.store.nowMs = Date.parse('2027-02-02T10:00:00Z') + d * DAY;
    await tickOrg(
      ORG,
      t.deps([fixer('H-01', () => [fixInput({ targetPath: `${UNIT}/slots/${i}` })])]),
    );
  }
  expect(t.logs.filter(([m]) => m === 'health.repeatFix')).toEqual([]);
  expect(t.logs).toContainEqual(['health.repeatCheck', { orgId: ORG, checkId: 'H-01', nights: 3 }]);
});

it('[R-HLT-009] a run counts one fix per target, however many times it is applied', async () => {
  const t = setup();
  await tickOrg(ORG, t.deps([fixer('H-01', () => [target, target])]));
  t.store.nowMs += DAY;
  await tickOrg(ORG, t.deps([fixer('H-01', () => [])]));
  expect(t.logs.filter(([m]) => m === 'health.repeatFix')).toEqual([]);
});
