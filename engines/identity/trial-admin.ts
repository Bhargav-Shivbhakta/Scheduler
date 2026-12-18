import { invalidInput } from './errors';
import { makeEvent } from './people';
import { accessFor, trialWorkerAccess } from './trial-access';
import { membershipChangedEvent } from './membership-event';
import { emailIndexPath, membershipPath, orgPath, personPath, unitPath } from './paths';
import type { IdentityDeps } from './ports';
import { TrialRefusal } from './trial-errors';
import { emailHmac, normalizeSdsuEmail } from './trial-email';
import { TRIAL_GATE_PATH, trialGateMissing, type TrialGateDoc } from './trial-gate';
import { allowPath } from './trial-link';
import { entry } from './trial-audit';
import { isOwnerAddress, requireOwnerListHealthy } from './trial-owner';
import type {
  DomainEvent,
  OrgDoc,
  PersonDoc,
  PlatformCtx,
  UnitDoc,
  UnitRole,
  WorkerAccess,
  Written,
} from './types';

export const MAX_TESTERS = 10;
export const metaPath = (orgId: string): string => `orgs/${orgId}/trialMeta/testers`;
const ROLES: readonly UnitRole[] = ['worker', 'host', 'unit_admin'];

export interface TesterGrant {
  readonly unitId: string;
  readonly role: UnitRole;
}
export interface AddTesterInput {
  readonly email: unknown;
  readonly grants: unknown;
  readonly consentRecordedAt: unknown;
}
export interface TrialAdminCfg {
  readonly pepper: string;
}
interface Meta {
  readonly pids: readonly string[];
}

export function parseGrants(raw: unknown): TesterGrant[] {
  if (!Array.isArray(raw) || raw.length < 1 || raw.length > 12)
    throw invalidInput('Give 1 to 12 roles.');
  return raw.map((g: unknown) => {
    const r = g as { unitId?: unknown; role?: unknown };
    if (typeof r?.unitId !== 'string' || !ROLES.includes(r.role as UnitRole))
      throw invalidInput('A role is not valid.');
    return { unitId: r.unitId, role: r.role as UnitRole };
  });
}

/** A date only (YYYY-MM-DD), a real calendar day, and not in the future. */
function parseConsentDate(raw: unknown, now: Date): string {
  const m = typeof raw === 'string' ? /^(\d{4})-(\d{2})-(\d{2})$/.exec(raw) : null;
  const at = m ? Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3])) : NaN;
  const real = m !== null && new Date(at).toISOString().slice(0, 10) === raw;
  if (!real || at > now.getTime()) throw invalidInput('Enter the consent date.');
  return raw as string;
}

export async function trialOrg(deps: IdentityDeps, orgId: string): Promise<OrgDoc> {
  const org = await deps.tx.get<OrgDoc>(orgPath(orgId));
  if (org?.kind !== 'trial') throw new TrialRefusal('NOT_TRIAL_ORG');
  return org;
}

export async function requireUnits(
  deps: IdentityDeps,
  orgId: string,
  grants: readonly TesterGrant[],
) {
  for (const unitId of new Set(grants.map((g) => g.unitId))) {
    const unit = await deps.tx.get<UnitDoc>(unitPath(orgId, unitId));
    if (unit?.status !== 'active') throw invalidInput('That unit does not exist.');
  }
}

/**
 * Adds a trial tester: owner only, trial orgs only, `@sdsu.edu` only, at most 10, roles
 * `worker`/`host`/`unit_admin`, the consent date required. Everyone but the owner's own worker
 * account also needs the trial gate (spec §0). The owner's own address may only be `worker`
 * (P-67); that refusal is returned (and audited), not thrown, so the entry commits.
 */
// @rule R-ACC-021
export async function addTester(
  owner: PlatformCtx,
  orgId: string,
  input: AddTesterInput,
  cfg: TrialAdminCfg,
  deps: IdentityDeps,
): Promise<Written<{ pid: string; existing: boolean; refused?: 'OWNER_ONLY_WORKER' }>> {
  const org = await trialOrg(deps, orgId);
  const email = normalizeSdsuEmail(input?.email);
  if (email === undefined) throw new TrialRefusal('WRONG_ACCOUNT');
  const grants = parseGrants(input.grants);
  const consent = parseConsentDate(input.consentRecordedAt, deps.now());
  const hmac = emailHmac(cfg.pepper, email);
  const at = deps.now().toISOString();
  const nonWorker = grants.some((g) => g.role !== 'worker');
  if (nonWorker) await requireOwnerListHealthy(deps, cfg.pepper);
  const isOwner = await isOwnerAddress(deps, cfg.pepper, email);
  if (isOwner && nonWorker) {
    const refused = entry(
      owner,
      'trialAdmin.refuseOwnerRole',
      orgPath(orgId),
      { role: 'refused' },
      at,
    );
    return {
      value: { pid: '', existing: false, refused: 'OWNER_ONLY_WORKER' },
      audit: [refused],
      events: [],
    };
  }
  if (!isOwner) await requireGate(deps, org);
  await requireUnits(deps, orgId, grants);
  const access = trialWorkerAccess(org, at);
  return create(owner, { orgId, email, hmac, grants, consent, at, access }, deps);
}

async function requireGate(deps: IdentityDeps, org: OrgDoc): Promise<void> {
  const gate = await deps.tx.get<TrialGateDoc>(TRIAL_GATE_PATH);
  const missing = trialGateMissing(org, gate, deps.now());
  if (missing.length > 0) throw new TrialRefusal('TRIAL_GATE_INCOMPLETE', missing.join(','));
}

interface Fresh {
  orgId: string;
  email: string;
  hmac: string;
  grants: readonly TesterGrant[];
  consent: string;
  at: string;
  access: WorkerAccess;
}

async function create(owner: PlatformCtx, f: Fresh, deps: IdentityDeps) {
  const index = await deps.tx.get<{ pid: string }>(emailIndexPath(f.orgId, f.hmac));
  const allowed = await deps.tx.get<{ active?: boolean }>(allowPath(f.orgId, f.hmac));
  if (index && allowed?.active === true)
    return { value: { pid: index.pid, existing: true }, audit: [], events: [] };
  const meta = await deps.tx.get<Meta>(metaPath(f.orgId));
  const pids = meta?.pids ?? [];
  if (pids.length >= MAX_TESTERS) throw invalidInput('A trial has at most 10 testers.');
  const pid = index?.pid ?? deps.newId();
  const person: PersonDoc = {
    emailLower: f.email,
    displayName: f.email.split('@')[0] as string,
    samlSubject: null,
    authUid: null,
    status: 'active',
    orgAdmin: false,
    tokensValidAfter: deps.now(),
    lastActiveAt: null,
    trialConsentRecordedAt: f.consent,
    trialNoticeAck: null,
    createdAt: f.at,
    updatedAt: f.at,
    updatedBy: owner.uid,
  };
  deps.tx.set(personPath(f.orgId, pid), person);
  deps.tx.set(emailIndexPath(f.orgId, f.hmac), { pid, createdAt: f.at });
  deps.tx.set(allowPath(f.orgId, f.hmac), { pid, active: true, createdAt: f.at });
  deps.tx.set(metaPath(f.orgId), { pids: [...pids, pid] });
  const events = writeGrants(owner, f, pid, deps);
  const after = { roles: [...new Set(f.grants.map((g) => g.role))], consentRecordedAt: f.consent };
  const audit = [entry(owner, 'trialAdmin.add', personPath(f.orgId, pid), after, f.at)];
  return { value: { pid, existing: false }, audit, events };
}

function writeGrants(owner: PlatformCtx, f: Fresh, pid: string, deps: IdentityDeps): DomainEvent[] {
  const events: DomainEvent[] = [
    makeEvent(deps, 'person.added', { orgId: f.orgId, personId: pid }),
  ];
  for (const unitId of new Set(f.grants.map((g) => g.unitId))) {
    const roles = f.grants.filter((g) => g.unitId === unitId).map((g) => g.role);
    deps.tx.set(membershipPath(f.orgId, unitId, pid), {
      orgId: f.orgId,
      personId: pid,
      roles,
      ...accessFor(roles, f.access),
      active: true,
      createdAt: f.at,
      updatedAt: f.at,
      updatedBy: owner.uid,
    });
    events.push(
      membershipChangedEvent(
        { orgPath: orgPath(f.orgId), unitId, personId: pid, roles, previousRoles: [] },
        deps,
      ),
    );
  }
  return events;
}
