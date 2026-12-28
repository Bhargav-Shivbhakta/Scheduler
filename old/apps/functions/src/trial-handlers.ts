import {
  acknowledgeTrialNotice,
  addTester,
  listTesters,
  removeTester,
  setTesterRoles,
  resolvePlatformOwner,
  resolveSessionChecked,
  setGateDate,
  TrialRefusal,
  notAuthorized,
  IdentityError,
  type OrgDoc,
} from '@scheduler/engine-identity';
import { addTrialClass } from '@scheduler/pack-proctoring';
import { writeTrail } from './audit-trail';
import type { Runtime } from './identity-handlers';

/** The trial org is found by its slug; the owner never passes an organization ID. */
export const TRIAL_SLUG = 'sdsu-trial';
/** The owner's second factor for `trialAdmin.*` must be at most 1 hour old (spec §3). */
export const OWNER_FACTOR_MAX_AGE_MS = 3_600_000;

export interface TrialConfig {
  /** `TRIAL_LINK_PEPPER` from Secret Manager. */
  readonly pepper: string;
}

function exactKeys(data: unknown, keys: readonly string[]): Record<string, unknown> {
  const ok = typeof data === 'object' && data !== null && !Array.isArray(data);
  const record = ok ? (data as Record<string, unknown>) : {};
  if (!ok || Object.keys(record).some((k) => !keys.includes(k)))
    throw new IdentityError('INVALID_INPUT', 'The request is not valid.');
  return record;
}

/** Callable `trial.acknowledge`: the only callable (with `devices.unregister`) open before the notice is agreed. */
// @rule R-ACC-020
export function trialAcknowledge(rawToken: unknown, data: unknown, runtime: Runtime) {
  return runtime.transact(async (deps) => {
    const ctx = await resolveSessionChecked(rawToken, deps, { skipTrialNotice: true });
    // A person-level write: refused in the records-only 30 days (R-ACC-038, checklist 61).
    if (ctx.recordsOnly === true) throw notAuthorized();
    const input = exactKeys(data, ['textVersion']);
    const written = await acknowledgeTrialNotice(ctx, input.textVersion, deps);
    await writeTrail(deps, ctx.orgId, written);
    return written.value;
  });
}

export async function trialOrgId(
  deps: Parameters<Parameters<Runtime['transact']>[0]>[0],
): Promise<string> {
  const fixed = process.env['TRIAL_ORG_ID'] ?? '';
  if (fixed !== '') {
    const org = await deps.tx.get<OrgDoc>(`orgs/${fixed}`);
    if (org?.kind !== 'trial') throw new TrialRefusal('NOT_TRIAL_ORG');
    return fixed;
  }
  const found = await deps.tx.findOne<OrgDoc>('orgs', 'slug', TRIAL_SLUG);
  if (found?.data.kind !== 'trial') throw new TrialRefusal('NOT_TRIAL_ORG');
  return found.id;
}

/** Callable `trialAdmin.add`: platform owner only (needs a fresh second factor). */
// @rule R-ACC-021
export async function trialAdminAdd(
  rawToken: unknown,
  data: unknown,
  rt: Runtime,
  cfg: TrialConfig,
) {
  const out = await rt.transact(async (deps) => {
    const owner = await resolvePlatformOwner(rawToken, deps, OWNER_FACTOR_MAX_AGE_MS, 'phone');
    const input = exactKeys(data, ['email', 'grants', 'consentRecordedAt']);
    const orgId = await trialOrgId(deps);
    const written = await addTester(owner, orgId, input as never, cfg, {
      ...deps,
      ownerPepper: cfg.pepper,
    });
    await writeTrail(deps, orgId, written);
    return written.value;
  });
  // The refusal is returned from the transaction so its audit entry commits, then thrown.
  if (out.refused !== undefined) throw new TrialRefusal(out.refused);
  return { pid: out.pid, existing: out.existing };
}

/** Callable `trialAdmin.remove`: platform owner only. */
// @rule R-ACC-021
export function trialAdminRemove(rawToken: unknown, data: unknown, rt: Runtime, cfg: TrialConfig) {
  return rt.transact(async (deps) => {
    const owner = await resolvePlatformOwner(rawToken, deps, OWNER_FACTOR_MAX_AGE_MS, 'phone');
    const input = exactKeys(data, ['email', 'erase']);
    const orgId = await trialOrgId(deps);
    const written = await removeTester(owner, orgId, input as never, cfg, deps);
    await writeTrail(deps, orgId, written);
    return written.value;
  });
}

/** Callable `trialAdmin.setGateDate`: platform owner only; the dates for gate items 3 and 4. */
// @rule R-ACC-021
export function trialAdminGateDate(rawToken: unknown, data: unknown, rt: Runtime) {
  return rt.transact(async (deps) => {
    const owner = await resolvePlatformOwner(rawToken, deps, OWNER_FACTOR_MAX_AGE_MS, 'phone');
    const input = exactKeys(data, ['item', 'date']);
    const orgId = await trialOrgId(deps);
    const written = await setGateDate(owner, orgId, input.item, input.date, deps);
    await writeTrail(deps, orgId, written);
    return written.value;
  });
}

/** Callable `trial.addClass`: a unit admin or host adds a class by hand, in a trial org only. */
// @rule R-EXM-040
export function trialAddClass(rawToken: unknown, data: unknown, runtime: Runtime) {
  return runtime.transact(async (deps) => {
    const ctx = await resolveSessionChecked(rawToken, deps);
    const input = exactKeys(data, ['unitPath', 'courseCode', 'title', 'termId', 'hostId']);
    const written = await addTrialClass(ctx, input as never, deps);
    await writeTrail(deps, ctx.orgId, written);
    return written.value;
  });
}

/** Callable `trialAdmin.list`: platform owner only; the testers for `#/owner/trial`. */
// @rule R-ACC-021
export function trialAdminList(rawToken: unknown, data: unknown, rt: Runtime) {
  return rt.transact(async (deps) => {
    await resolvePlatformOwner(rawToken, deps, OWNER_FACTOR_MAX_AGE_MS, 'phone');
    exactKeys(data ?? {}, []);
    const orgId = await trialOrgId(deps);
    const org = await deps.tx.get<OrgDoc>(`orgs/${orgId}`);
    const profile = await deps.tx.get<{ timezone?: string }>(`orgs/${orgId}/public/profile`);
    const ends = org?.trialEndsAt instanceof Date ? org.trialEndsAt.toISOString() : null;
    // The end date and the zone to show it in (L3-2 (c), L17-11).
    return {
      testers: await listTesters(orgId, deps),
      trialEndsAt: ends,
      timeZone: profile?.timezone ?? null,
    };
  });
}

/** Callable `trialAdmin.setRoles`: platform owner only; replaces one tester's roles. */
// @rule R-ACC-021
export async function trialAdminSetRoles(
  rawToken: unknown,
  data: unknown,
  rt: Runtime,
  cfg: TrialConfig,
) {
  const out = await rt.transact(async (deps) => {
    const owner = await resolvePlatformOwner(rawToken, deps, OWNER_FACTOR_MAX_AGE_MS, 'phone');
    const input = exactKeys(data, ['email', 'grants']);
    const orgId = await trialOrgId(deps);
    const written = await setTesterRoles(owner, orgId, input as never, cfg, {
      ...deps,
      ownerPepper: cfg.pepper,
    });
    await writeTrail(deps, orgId, written);
    return written.value;
  });
  if (out.refused !== undefined) throw new TrialRefusal(out.refused);
  return { changed: out.changed };
}
