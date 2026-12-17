import { invalidInput } from './errors';
import { requireRole } from './guards';
import { membershipPath, parseUnitPath } from './paths';
import type { IdentityDeps } from './ports';
import type { Ctx, MembershipDoc, Written } from './types';
import { requireId } from './validate';

export interface GradingChange {
  /** The previous default, or null when none was set. */
  readonly before: number | null;
  readonly changed: boolean;
}

/** One week has 10 080 minutes; a default can never exceed it. */
const MAX_MINUTES = 7 * 24 * 60;

/**
 * Sets a worker's default weekly grading minutes in a unit (a whole number of minutes). Changes
 * only that one field; nothing is written when the value is the same. The audit entry records
 * before and after; Hours uses the value for allocations and never rewrites weeks already written.
 */
export async function setGradingDefault(
  ctx: Ctx,
  unitPath: string,
  personId: unknown,
  minutes: unknown,
  deps: IdentityDeps,
): Promise<Written<GradingChange>> {
  requireRole(ctx, unitPath, 'unit_admin');
  const { orgId, unitId } = parseUnitPath(unitPath);
  const pid = requireId(personId, 'person');
  if (
    !Number.isSafeInteger(minutes) ||
    (minutes as number) < 0 ||
    (minutes as number) > MAX_MINUTES
  )
    throw invalidInput('The grading minutes are not valid.');
  const value = minutes as number;
  const path = membershipPath(orgId, unitId, pid);
  const current = await deps.tx.get<MembershipDoc>(path);
  if (!current?.active) throw invalidInput('That person is not in this unit.');
  const before = current.defaultGradingMinutesPerWeek ?? null;
  if (before === value) return { value: { before, changed: false }, audit: [], events: [] };
  const at = deps.now().toISOString();
  deps.tx.set(path, {
    ...current,
    defaultGradingMinutesPerWeek: value,
    updatedAt: at,
    updatedBy: ctx.pid,
  });
  const audit = {
    actorId: ctx.pid,
    action: 'membership.gradingDefault',
    target: path,
    before: { defaultGradingMinutesPerWeek: before },
    after: { defaultGradingMinutesPerWeek: value },
    at,
  };
  return { value: { before, changed: true }, audit: [audit], events: [] };
}
