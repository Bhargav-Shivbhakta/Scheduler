import type { CheckId, CheckPort } from '@scheduler/engine-health';

export interface SweepCount {
  readonly checked: number;
  readonly fixed: number;
  readonly failed: number;
}

/**
 * A check backed by an existing sweeper's own exported engine function (R-HLT-002): the nightly
 * run calls the same code as the minute-level sweeper, without a look-back limit, for ONE
 * organization (the sources are filtered to its paths), and counts what it fixed.
 */
export function sweeperCheck(
  id: CheckId,
  run: (orgId: string, now: Date) => Promise<SweepCount>,
): CheckPort {
  return {
    id,
    async run(ctx) {
      const out = await run(ctx.orgId, new Date(ctx.nowMs));
      if (out.fixed > 0) await ctx.transact((s) => ctx.recordSweep(s, id, out.fixed));
      return { checked: out.checked, skippedHeld: 0, needs: [], failed: out.failed };
    },
  };
}

export const inOrg = (orgId: string, path: string): boolean => path.startsWith(`orgs/${orgId}/`);
