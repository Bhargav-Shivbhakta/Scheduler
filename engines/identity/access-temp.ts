import { accessError, invalidInput } from './errors';
import {
  endExclusive,
  addDays,
  orgZone,
  afterTerm,
  outOfRange,
  requireDate,
  startOfDay,
  todayIn,
} from './access-time';
import { exactInput, requireManage } from './access-guard';
import { MAX_ADDS_PER_DAY } from './access-limits';
import type { TermLimit } from './access-ceiling';
import { writeTemporary } from './access-temp-write';
import type { Wanted } from './access-temp-write';
export { MAX_ADDS_PER_DAY };
import { orgPath } from './paths';
import type { IdentityDeps } from './ports';
import type { Ctx, WorkerAccess, Written } from './types';

interface OrgPolicyLike {
  readonly softWeeklyMinutes?: unknown;
}

export const MAX_START_AHEAD_DAYS = 90;
/** Weekly grading minutes a temporary worker may be given: 0 to 20 hours, whole minutes (L18-10). */
export const MAX_GRADING_MINUTES = 1200;
const EMAIL = /^[a-z0-9._%+-]{1,64}@([a-z0-9-]+(?:\.[a-z0-9-]+)+)$/;

export interface AddedTemporary {
  readonly personId: string;
  readonly membershipPath: string;
  readonly version: number;
  /** False when this call repeated an earlier add with the same dates and changed nothing. */
  readonly created: boolean;
}

/** The domain of an allowed SDSU email, lowercased; any other domain is one fixed error (checklist 46). */
function allowedEmail(raw: unknown, domains: readonly string[] | undefined): string {
  const email = typeof raw === 'string' ? raw.trim().toLowerCase() : '';
  const domain = EMAIL.exec(email)?.[1];
  const ok = domain !== undefined && (domains ?? []).includes(domain);
  if (!ok)
    throw accessError('EMAIL_DOMAIN_NOT_ALLOWED', "Use the person's @sdsu.edu email address.");
  return email;
}

/**
 * Start today or later and within 90 days; end on or after the start and no later than the
 * current term's last day (P-68). The last day itself is allowed, so a temporary worker added on the term's
 * last day gets that one day. With no current term, nothing can be added.
 */
// @rule R-ACC-032
// @rule R-ACC-039
export function checkDates(
  startsOn: string,
  endsOn: string,
  today: string,
  termEndsOn: string | null,
): void {
  const latestStart = addDays(today, MAX_START_AHEAD_DAYS);
  if (startsOn < today || startsOn > latestStart || endsOn < startsOn) throw outOfRange('add');
  if (termEndsOn === null || endsOn > termEndsOn) throw afterTerm(termEndsOn);
}

async function gradingMinutes(deps: IdentityDeps, orgId: string, value: unknown): Promise<number> {
  const policy = await deps.tx.get<OrgPolicyLike>(`${orgPath(orgId)}/policy/current`);
  const soft = policy?.softWeeklyMinutes;
  const minutes = value === undefined ? 0 : value;
  const ok =
    typeof minutes === 'number' &&
    Number.isSafeInteger(minutes) &&
    minutes >= 0 &&
    minutes <= MAX_GRADING_MINUTES;
  if (!ok || typeof soft !== 'number' || minutes > soft)
    throw invalidInput('The grading minutes are not valid.');
  return minutes;
}

/**
 * A coordinator adds a temporary worker HR has already hired (P-38, P-49 (2)). One transaction
 * creates or updates the person and the membership, writes `access.temporaryAdded` (dates and
 * unit; never the email) and emits `membership.changed` with `previousRoles`. A retry with the
 * same dates returns the same membership; other dates are ALREADY_A_WORKER. The welcome notice is
 * queued by the hourly job on the start date (L14-7), and the worker answers the enrolment
 * question at first sign-in (L14-2).
 */
// @rule R-ACC-032
// @rule R-ACC-037
export async function addTemporary(
  ctx: Ctx,
  unitPath: string,
  raw: unknown,
  limit: TermLimit,
  deps: IdentityDeps,
): Promise<Written<AddedTemporary>> {
  const input = exactInput(raw, [
    'email',
    'startsOn',
    'endsOn',
    'gradingMinutesPerWeek',
    'hrHireConfirmed',
  ]);
  const m = await requireManage(ctx, unitPath, deps);
  if (input['hrHireConfirmed'] !== true)
    throw invalidInput('Confirm that HR has already hired this person.');
  const email = allowedEmail(input['email'], m.org.allowedEmailDomains);
  const zone = await orgZone(deps, m.orgId);
  const startsOn = requireDate(input['startsOn'], 'start date');
  const endsOn = requireDate(input['endsOn'], 'end date');
  const today = todayIn(deps.now().getTime(), zone);
  const termEnd = await limit.termEndOn(startsOn);
  checkDates(startsOn, endsOn, today, termEnd === null ? null : requireDate(termEnd, 'term end'));
  const minutes = await gradingMinutes(deps, m.orgId, input['gradingMinutesPerWeek']);
  const access: WorkerAccess = {
    startsAt: startsOn === today ? deps.now().toISOString() : startOfDay(startsOn, zone),
    endsAt: endExclusive(endsOn, zone),
    kind: 'temporary',
    termIds: [],
    setBy: 'coordinator',
    noticeSentFor: null,
  };
  const wanted: Wanted = { email, startsOn, endsOn, minutes, access };
  return writeTemporary(ctx, { unitPath, orgId: m.orgId, unitId: m.unitId, today }, wanted, deps);
}
