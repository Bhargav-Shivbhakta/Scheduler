import { record } from '@scheduler/engine-audit';
import { allowHoursField, readOwnWeek } from '@scheduler/engine-hours';
import type { OwnWeek } from '@scheduler/engine-hours';
import type { Ctx } from '@scheduler/engine-identity';
import type { TxScope } from '@scheduler/engine-booking';
import { rec, str } from './api-docs';
import { readInput, startRead, workerUnits } from './api-common';
import type { ApiRuntimes } from './api-common';
import { fourWeeks, orgPolicyOf, pickWeek, refusedWeek } from './api-weeks';
import type { WeekInfo } from './api-weeks';

export const OTHER_DEPARTMENT = 'Other department';

export interface UnitLine {
  readonly unit: { readonly id: string; readonly name: string };
  allocatedMinutes: number;
  proctoringMinutes: number;
}

/** Per unit: the caller's own units by name; a unit they have left is only "Other department" (R-API-005). */
async function unitLines(ctx: Ctx, scope: TxScope, ledger: OwnWeek): Promise<UnitLine[]> {
  const own = new Set(workerUnits(ctx));
  const lines = new Map<string, UnitLine>();
  const line = async (unitId: string): Promise<UnitLine> => {
    const key = own.has(unitId) ? unitId : 'other';
    const found = lines.get(key);
    if (found !== undefined) return found;
    const name = own.has(unitId)
      ? str(
          rec(await scope.tx.get<unknown>(`orgs/${ctx.orgId}/units/${unitId}`), 'unit')['name'],
          'unit',
        )
      : OTHER_DEPARTMENT;
    const made = { unit: { id: key, name }, allocatedMinutes: 0, proctoringMinutes: 0 };
    lines.set(key, made);
    return made;
  };
  for (const [unitId, minutes] of Object.entries(ledger.allocatedByUnit))
    (await line(unitId)).allocatedMinutes += minutes;
  for (const e of ledger.entries) (await line(e.unitId)).proctoringMinutes += e.minutes;
  return [...lines.values()];
}

/** The week's view for one person: totals, per-unit lines, and the four selectable weeks. */
export async function weekView(
  ctx: Ctx,
  scope: TxScope,
  week: WeekInfo,
  ctxWeeks: { weeks: readonly WeekInfo[]; limitMinutes: number },
) {
  const ledger = await readOwnWeek(ctx, week.weekKey, scope);
  const units = await unitLines(ctx, scope, ledger);
  return {
    weekKey: week.weekKey,
    weekStart: week.weekStart,
    weekEnd: week.weekEnd,
    weeks: ctxWeeks.weeks.map((w) => ({ weekKey: w.weekKey, weekStart: w.weekStart })),
    current: ctxWeeks.weeks[1]?.weekKey as string,
    limitMinutes: ctxWeeks.limitMinutes,
    allocatedMinutes: units.reduce((n, u) => n + u.allocatedMinutes, 0),
    proctoringMinutes: ledger.workMinutes,
    units,
  };
}

/**
 * Callable `hours.mine` (P-53): last week, this week or the next two, by the organization's zone
 * and workweek. One audited `self` read per call (R-API-005); a refused week is logged too.
 */
// @rule R-API-004, R-API-005
export async function hoursMine(rawToken: unknown, data: unknown, rt: ApiRuntimes) {
  const input = readInput(data, [], ['weekKey']);
  const ctx = await startRead(rawToken, rt);
  const out = await rt.booking.transact(async (scope) => {
    const org = await orgPolicyOf(scope.tx, ctx.orgId);
    const weeks = fourWeeks(scope.now().getTime(), org.timeZone, org.policy.workweekStartDay);
    const week = pickWeek(weeks, input['weekKey']);
    if (week === undefined) {
      const entry = {
        actorId: ctx.pid,
        action: 'read.denied',
        target: `orgs/${ctx.orgId}/people/${ctx.pid}`,
        categories: ['hours'],
      };
      await record(scope.auditTx, ctx.orgId, entry, { ...scope, allowField: allowHoursField });
      return undefined;
    }
    return weekView(ctx, scope, week, { weeks, limitMinutes: org.policy.softWeeklyMinutes });
  });
  if (out === undefined) throw refusedWeek();
  return out;
}
