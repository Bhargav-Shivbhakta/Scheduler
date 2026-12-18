import { accessError, invalidInput, notAuthorized, recordInvalid } from './errors';
import { parseWorkerAccess } from './access-window';
import { requireRole } from './guards';
import { membershipPath, orgPath, parseUnitPath, personPath } from './paths';
import type { IdentityDeps } from './ports';
import type { Ctx, MembershipDoc, OrgDoc, PersonDoc, WorkerAccess } from './types';
import { requireId } from './validate';

export const SEVEN_DAYS_MS = 7 * 86_400_000;

export const EXTEND_REASONS = [
  'more_work',
  'term_extended',
  'dates_changed',
  'correction',
] as const;
export const END_EARLY_REASONS = ['dates_changed', 'no_longer_needed', 'correction'] as const;
export const REOPEN_REASONS = [
  'more_work',
  'term_extended',
  'dates_changed',
  'correction',
] as const;

/** A reason is a fixed code from the list; no free text and no HR or employment reasons (R-PRV-004). */
export function requireReason<T extends string>(value: unknown, allowed: readonly T[]): T {
  if (typeof value !== 'string' || !allowed.includes(value as T))
    throw invalidInput('The reason is not on the list.');
  return value as T;
}

/** Copies a request once and refuses any key outside `keys` (checklist 3). */
export function exactInput(raw: unknown, keys: readonly string[]): Record<string, unknown> {
  const ok = typeof raw === 'object' && raw !== null && !Array.isArray(raw);
  const copy = ok ? Object.fromEntries(Object.entries(raw as object)) : {};
  if (!ok || Object.keys(copy).some((k) => !keys.includes(k)))
    throw invalidInput('The request is not valid.');
  return copy;
}

export interface Manage {
  readonly orgId: string;
  readonly unitId: string;
  readonly org: OrgDoc;
}

/**
 * Who may add, extend, end early or reopen worker access: the unit admin of that unit only. An
 * organization admin has no unit role by being one, so is refused (least access). A trial
 * organization refuses all four (L14-3); its testers follow `trialEndsAt` (T2-017).
 */
// @rule R-ACC-032
// @rule R-ACC-037
export async function requireManage(
  ctx: Ctx,
  unitPath: string,
  deps: IdentityDeps,
): Promise<Manage> {
  requireRole(ctx, unitPath, 'unit_admin');
  const { orgId, unitId } = parseUnitPath(unitPath);
  const org = await deps.tx.get<OrgDoc>(orgPath(orgId));
  if (org === undefined) throw recordInvalid('organization');
  if (org.kind === 'trial') throw notAuthorized();
  return { orgId, unitId, org };
}

export interface Target {
  readonly path: string;
  readonly current: MembershipDoc;
  readonly person: PersonDoc;
  readonly access: WorkerAccess;
  readonly pid: string;
}

/** The worker membership to change, with its window parsed; the stale-version check lives here. */
export async function loadTarget(
  deps: IdentityDeps,
  m: Manage,
  personId: unknown,
  expectedVersion: unknown,
  allowClosedRole = false,
): Promise<Target> {
  const pid = requireId(personId, 'person');
  const path = membershipPath(m.orgId, m.unitId, pid);
  const current = await deps.tx.get<MembershipDoc>(path);
  const person = await deps.tx.get<PersonDoc>(personPath(m.orgId, pid));
  if (
    current === undefined ||
    person === undefined ||
    (!allowClosedRole && !current.roles.includes('worker')) ||
    (allowClosedRole && current.workerAccess === undefined)
  )
    throw invalidInput('That person is not a worker in this unit.');
  if (!Number.isSafeInteger(expectedVersion) || (expectedVersion as number) < 0)
    throw invalidInput('The version is not valid.');
  const access = parseWorkerAccess(current.workerAccess);
  if ((current.version ?? 0) !== expectedVersion)
    throw accessError(
      'VERSION_CONFLICT',
      "Someone else just changed this person's access. Here are the current dates.",
      { startsAt: access.startsAt, endsAt: access.endsAt, version: current.version ?? 0 },
    );
  return { path, current, person, access, pid };
}
