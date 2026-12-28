import { invalidInput } from './errors';
import { accessFor, trialWorkerAccess } from './trial-access';
import { membershipChangedEvent } from './membership-event';
import { membershipPath, orgPath, personPath } from './paths';
import type { IdentityDeps } from './ports';
import { TrialRefusal } from './trial-errors';
import { emailHmac, normalizeSdsuEmail } from './trial-email';
import {
  metaPath,
  parseGrants,
  requireUnits,
  trialOrg,
  type TesterGrant,
  type TrialAdminCfg,
} from './trial-admin';
import { emailIndexPath } from './paths';
import { entry } from './trial-audit';
import { isOwnerAddress, requireOwnerListHealthy } from './trial-owner';
import type { DomainEvent, PersonDoc, PlatformCtx, UnitRole, WorkerAccess, Written } from './types';

export interface TesterRow {
  readonly pid: string;
  /** The tester's own @sdsu.edu address: shown to the platform owner only (the trial list). */
  readonly email: string;
  readonly roles: readonly { readonly unitId: string; readonly roles: readonly UnitRole[] }[];
  readonly agreed: boolean;
  /** When the person agreed to the notice (ISO), or null. */
  readonly agreedAt: string | null;
  readonly consentRecordedAt: string | null;
  readonly invitedAt: string;
}

/**
 * The trial's testers for the owner screen: at most 10 rows from the tester list. Reads only
 * `orgs/{o}/trialMeta/testers`, never a collection scan, and shows no ID number of any kind.
 */
// @rule R-ACC-021
export async function listTesters(orgId: string, deps: IdentityDeps): Promise<TesterRow[]> {
  await trialOrg(deps, orgId);
  const meta = await deps.tx.get<{ pids: readonly string[] }>(metaPath(orgId));
  const rows: TesterRow[] = [];
  for (const pid of meta?.pids ?? []) {
    const p = await deps.tx.get<PersonDoc>(personPath(orgId, pid));
    if (p?.status !== 'active') continue;
    const ms = await deps.tx.listMemberships(orgId, pid);
    rows.push({
      pid,
      email: p.emailLower,
      roles: ms
        .filter((m) => m.data.active)
        .map((m) => ({ unitId: m.unitId, roles: m.data.roles })),
      agreed: p.trialNoticeAck != null,
      agreedAt: p.trialNoticeAck?.at ?? null,
      consentRecordedAt: p.trialConsentRecordedAt ?? null,
      invitedAt: p.createdAt,
    });
  }
  return rows;
}

/**
 * Replaces a tester's roles (platform owner only). The owner's own address stays worker-only
 * (P-67; the refusal is returned and audited). A role the tester no longer holds closes its
 * membership, so Booking releases the slots; a host or unit admin still needs the second factor
 * at sign-in (R-SEC-068).
 */
// @rule R-ACC-021
export async function setTesterRoles(
  owner: PlatformCtx,
  orgId: string,
  input: { readonly email: unknown; readonly grants: unknown },
  cfg: TrialAdminCfg,
  deps: IdentityDeps,
): Promise<Written<{ changed: boolean; refused?: 'OWNER_ONLY_WORKER' }>> {
  const org = await trialOrg(deps, orgId);
  const email = normalizeSdsuEmail(input?.email);
  if (email === undefined) throw new TrialRefusal('WRONG_ACCOUNT');
  const grants = parseGrants(input.grants);
  const at = deps.now().toISOString();
  const nonWorker = grants.some((g) => g.role !== 'worker');
  if (nonWorker) await requireOwnerListHealthy(deps, cfg.pepper);
  if (nonWorker && (await isOwnerAddress(deps, cfg.pepper, email))) {
    const a = entry(owner, 'trialAdmin.refuseOwnerRole', orgPath(orgId), { role: 'refused' }, at);
    return { value: { changed: false, refused: 'OWNER_ONLY_WORKER' }, audit: [a], events: [] };
  }
  const index = await deps.tx.get<{ pid: string }>(
    emailIndexPath(orgId, emailHmac(cfg.pepper, email)),
  );
  const person = index ? await deps.tx.get<PersonDoc>(personPath(orgId, index.pid)) : undefined;
  if (!index || person?.status !== 'active') throw invalidInput('That tester does not exist.');
  await requireUnits(deps, orgId, grants);
  const events = await writeRoles(
    owner,
    { orgId, pid: index.pid, grants, at, access: trialWorkerAccess(org, at) },
    deps,
  );
  const roles = [...new Set(grants.map((g) => g.role))];
  const audit = [entry(owner, 'trialAdmin.setRoles', personPath(orgId, index.pid), { roles }, at)];
  return { value: { changed: true }, audit, events };
}

async function writeRoles(
  owner: PlatformCtx,
  f: {
    orgId: string;
    pid: string;
    grants: readonly TesterGrant[];
    at: string;
    access: WorkerAccess;
  },
  deps: IdentityDeps,
): Promise<DomainEvent[]> {
  const events: DomainEvent[] = [];
  const before = await deps.tx.listMemberships(f.orgId, f.pid);
  const units = new Set([...before.map((m) => m.unitId), ...f.grants.map((g) => g.unitId)]);
  for (const unitId of units) {
    const was = before.find((m) => m.unitId === unitId);
    const previousRoles = was?.data.active === true ? was.data.roles : [];
    const roles = f.grants.filter((g) => g.unitId === unitId).map((g) => g.role);
    if (sameRoles(previousRoles, roles)) continue;
    deps.tx.set(membershipPath(f.orgId, unitId, f.pid), {
      orgId: f.orgId,
      personId: f.pid,
      roles,
      ...accessFor(roles, f.access),
      active: roles.length > 0,
      createdAt: was?.data.createdAt ?? f.at,
      updatedAt: f.at,
      updatedBy: owner.uid,
    });
    events.push(
      membershipChangedEvent(
        { orgPath: orgPath(f.orgId), unitId, personId: f.pid, roles, previousRoles },
        deps,
      ),
    );
  }
  return events;
}

const sameRoles = (a: readonly UnitRole[], b: readonly UnitRole[]): boolean =>
  a.length === b.length && a.every((r) => b.includes(r));
