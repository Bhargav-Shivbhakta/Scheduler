import { describe, expect, it, vi } from 'vitest';
import type { CheckContext, HealthScope } from '@scheduler/engine-health';
import { sweeperCheck } from './health-sweeper';

function ctx(swept: [string, number][]): CheckContext {
  const scope = {} as HealthScope;
  return {
    orgId: 'o1',
    runDate: '2027-02-02',
    sinceMs: 0,
    cursor: undefined,
    limit: 100,
    nowMs: Date.parse('2027-02-02T10:00:00Z'),
    holdsReadable: true,
    transact: (fn) => fn(scope),
    recordFix: () => Promise.resolve(),
    recordSweep: (_s, id, n) => {
      swept.push([id, n]);
      return Promise.resolve();
    },
  };
}

describe('sweeper-backed checks', () => {
  it('[R-HLT-002] run the sweeper for one organization and count what it fixed', async () => {
    const swept: [string, number][] = [];
    const run = vi.fn(() => Promise.resolve({ checked: 5, fixed: 2, failed: 1 }));
    const page = await sweeperCheck('H-09', run).run(ctx(swept));
    expect(run).toHaveBeenCalledWith('o1', new Date('2027-02-02T10:00:00Z'));
    expect(page).toEqual({ checked: 5, skippedHeld: 0, needs: [], failed: 1 });
    expect(swept).toEqual([['H-09', 2]]);
  });

  it('[R-HLT-002] a night with nothing fixed records no fix', async () => {
    const swept: [string, number][] = [];
    await sweeperCheck('H-01', () => Promise.resolve({ checked: 3, fixed: 0, failed: 0 })).run(
      ctx(swept),
    );
    expect(swept).toEqual([]);
  });

  it('[R-HLT-011] a sweeper that throws fails the check, not the run', async () => {
    await expect(
      sweeperCheck('H-12', () => Promise.reject(new Error('down'))).run(ctx([])),
    ).rejects.toThrow('down');
  });
});
