import type { BookingTx } from '../booking';
import { requireRole } from '../identity';
import type { Ctx } from '../identity';
import { AttendanceError } from './errors';
import { notAuthorized } from './guard';

const PAGE = 100;
const MAX_PAGES = 5;

/** Which role lets this caller decide in the unit: its unit admin, else the organization admin. */
export function deciderRole(ctx: Ctx, unitPath: string): 'unit' | 'org' {
  try {
    requireRole(ctx, unitPath, 'unit_admin');
    return 'unit';
  } catch {
    requireRole(ctx, unitPath.split('/units/')[0] as string, 'org_admin');
    return 'org';
  }
}

/**
 * True when an active unit admin outside `excluded` exists. Bounded to 500 memberships: a unit
 * with more cannot be checked, so the answer is DECIDER_UNKNOWN, never "no other admin" (T-48).
 */
async function otherAdminExists(
  tx: Pick<BookingTx, 'listPage'>,
  unitPath: string,
  excluded: ReadonlySet<string>,
): Promise<boolean> {
  let afterId: string | undefined;
  for (let page = 0; page < MAX_PAGES; page += 1) {
    const rows = await tx.listPage<{ roles?: unknown; active?: unknown }>(
      `${unitPath}/memberships`,
      { limit: PAGE, ...(afterId === undefined ? {} : { afterId }) },
    );
    const hit = rows.some(
      (r) =>
        r.data.active === true &&
        Array.isArray(r.data.roles) &&
        r.data.roles.includes('unit_admin') &&
        !excluded.has(r.id),
    );
    if (hit) return true;
    if (rows.length < PAGE) return false;
    afterId = rows[rows.length - 1]?.id;
  }
  throw new AttendanceError(
    'DECIDER_UNKNOWN',
    'Could not tell whether a unit admin can decide this; try again or ask a unit admin.',
  );
}

/**
 * The decider is neither the worker nor a host of the event (T-44). The organization admin may
 * decide only when the unit has no other unit admin who could.
 */
// @rule R-CHK-021
export async function requireDecider(
  tx: Pick<BookingTx, 'listPage'>,
  ctx: Ctx,
  unitPath: string,
  role: 'unit' | 'org',
  conflicted: readonly string[],
): Promise<void> {
  if (conflicted.includes(ctx.pid))
    throw notAuthorized('You cannot decide a record you are part of.');
  if (role === 'org' && (await otherAdminExists(tx, unitPath, new Set(conflicted))))
    throw notAuthorized('A unit admin of this unit must decide this.');
}
