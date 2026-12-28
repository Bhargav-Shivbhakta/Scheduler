import { describe, expect, it } from 'vitest';
import { planPurge, record } from './index';
import { T0, makeHarness } from './testing.fakes';

const DAY = 86_400_000;

/** A retention run over entries written by `record`: read them back, plan, check the plan. */
async function stored(ageDays: number[]) {
  const h = makeHarness();
  const deps = h.deps;
  const now = new Date(T0);
  for (const age of ageDays) {
    const entry = {
      actorId: 'pu1',
      action: 'slot.claimed',
      target: 'orgs/orgA/people/p1',
      categories: ['audit'],
    };
    await record(h.tx, 'orgA', entry, { ...deps, now: () => new Date(now.getTime() - age * DAY) });
  }
  h.tx.commit();
  const candidates = [...h.tx.docs].map(([path, data]) => ({
    path,
    category: 'audit',
    createdAt: (data as { at: string }).at,
    categories: (data as { categories: string[] }).categories,
  }));
  return { candidates, now };
}

describe('retention plan over recorded entries', () => {
  it('[R-PRV-018] leaves entries inside the schedule and plans only the older ones', async () => {
    const { candidates, now } = await stored([10, 29, 31, 400]);
    const due = planPurge({ retentionDays: { audit: 30 } }, now, candidates, []);
    expect(due).toEqual(['orgs/orgA/audit/id003', 'orgs/orgA/audit/id004']);
  });

  it('[R-PRV-018] [R-PRV-010] plans nothing without a schedule, however old the entries are', async () => {
    const { candidates, now } = await stored([10, 400, 4000]);
    expect(planPurge({}, now, candidates, [])).toEqual([]);
  });
});
