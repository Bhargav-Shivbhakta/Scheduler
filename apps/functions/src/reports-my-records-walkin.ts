import { readOwnWalkIns } from '@scheduler/engine-attendance';
import type { TxScope } from '@scheduler/engine-booking';
import type { Ctx } from '@scheduler/engine-identity';
import { reportCopy } from '@scheduler/pack-proctoring';

type Row = readonly (string | number | null)[];

/** Own walk-in requests that were not approved (R-CHK-039): no minutes, no other person named. */
export async function walkInRows(ctx: Ctx, scope: TxScope, unit: string): Promise<Row[]> {
  const own = await readOwnWalkIns(ctx, scope.tx, `orgs/${ctx.orgId}/units/${unit}`);
  const label = reportCopy().statusLabels.walk_in_not_approved;
  return own.map((w): Row => ['walk_in_not_approved', w.eventPath, null, null, 0, label]);
}
