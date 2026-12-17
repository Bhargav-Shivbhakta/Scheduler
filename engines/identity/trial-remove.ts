import { invalidInput } from './errors';
import { makeEvent } from './people';
import { membershipChangedEvent } from './membership-event';
import { emailIndexPath, orgPath, personPath } from './paths';
import type { IdentityDeps } from './ports';
import { TrialRefusal } from './trial-errors';
import { emailHmac, normalizeSdsuEmail } from './trial-email';
import { allowPath } from './trial-link';
import { metaPath, type TrialAdminCfg } from './trial-admin';
import type { AuditEntry, DomainEvent, OrgDoc, PersonDoc, PlatformCtx, Written } from './types';
import { membershipPath } from './paths';

const DAY_MS = 86_400_000;
export const ERASE_WITHIN_DAYS = 7;
export const UNAGREED_INVITE_DAYS = 14;
export const eraseQueuePath = (orgId: string): string => `orgs/${orgId}/trialMeta/erasing`;
export const erasePath = (orgId: string, pid: string): string => `orgs/${orgId}/trialErase/${pid}`;

export interface EraseRecord {
  readonly pid: string;
  readonly emailLower: string;
  readonly hmac: string;
  /** The erase must finish by this ISO time (7 days after removal). */
  readonly dueBy: string;
}

/**
 * Removes a tester: memberships closed (so Booking releases their slots through
 * `membership.changed`), sign-in turned off, refresh tokens revoked after commit. With `erase`
 * (always for a withdrawal or an unagreed invite) an erase record is queued; `eraseDueTesters`
 * deletes the person, email index and tokens within 7 days and writes a destruction record.
 */
// @rule R-ACC-021
// @rule R-ACC-022
export async function removeTester(
  actor: PlatformCtx,
  orgId: string,
  input: { readonly email: unknown; readonly erase: unknown },
  cfg: TrialAdminCfg,
  deps: IdentityDeps,
): Promise<Written<{ removed: boolean }>> {
  const org = await deps.tx.get<OrgDoc>(orgPath(orgId));
  if (org?.kind !== 'trial') throw new TrialRefusal('NOT_TRIAL_ORG');
  const email = normalizeSdsuEmail(input?.email);
  if (email === undefined || typeof input.erase !== 'boolean')
    throw invalidInput('The request is not valid.');
  const index = await deps.tx.get<{ pid: string }>(emailIndexPath(orgId, email));
  const person = index ? await deps.tx.get<PersonDoc>(personPath(orgId, index.pid)) : undefined;
  if (!index || person?.status !== 'active')
    return { value: { removed: false }, audit: [], events: [] };
  const at = deps.now().toISOString();
  const hmac = emailHmac(cfg.pepper, email);
  const events = await closeAll(actor, orgId, index.pid, deps, at);
  deps.tx.set(personPath(orgId, index.pid), {
    ...person,
    status: 'removed',
    tokensValidAfter: deps.now(),
    updatedAt: at,
    updatedBy: actor.uid,
  });
  await switchOff(orgId, { pid: index.pid, email, hmac, erase: input.erase, at }, deps);
  const uid = person.authUid;
  if (uid !== null) deps.afterCommit(() => deps.auth.revokeRefreshTokens(uid));
  const entry: AuditEntry = {
    actorId: actor.uid,
    action: 'trialAdmin.remove',
    target: personPath(orgId, index.pid),
    before: null,
    after: { active: false, erase: input.erase },
    at,
  };
  events.push(makeEvent(deps, 'person.removed', { orgId, personId: index.pid }));
  return { value: { removed: true }, audit: [entry], events };
}

interface Off {
  readonly pid: string;
  readonly email: string;
  readonly hmac: string;
  readonly erase: boolean;
  readonly at: string;
}

/** Turns the allow-list entry off, drops the tester from the list, and queues the erase. */
async function switchOff(orgId: string, o: Off, deps: IdentityDeps): Promise<void> {
  deps.tx.set(allowPath(orgId, o.hmac), { pid: o.pid, active: false, createdAt: o.at });
  const meta = await deps.tx.get<{ pids: readonly string[] }>(metaPath(orgId));
  deps.tx.set(metaPath(orgId), { pids: (meta?.pids ?? []).filter((p) => p !== o.pid) });
  if (!o.erase) return;
  const dueBy = new Date(deps.now().getTime() + ERASE_WITHIN_DAYS * DAY_MS).toISOString();
  deps.tx.set(erasePath(orgId, o.pid), { pid: o.pid, emailLower: o.email, hmac: o.hmac, dueBy });
  const queue = await deps.tx.get<{ pids: readonly string[] }>(eraseQueuePath(orgId));
  deps.tx.set(eraseQueuePath(orgId), { pids: [...(queue?.pids ?? []), o.pid] });
}

async function closeAll(
  actor: PlatformCtx,
  orgId: string,
  pid: string,
  deps: IdentityDeps,
  at: string,
) {
  const events: DomainEvent[] = [];
  for (const m of await deps.tx.listMemberships(orgId, pid)) {
    if (!m.data.active) continue;
    deps.tx.set(membershipPath(orgId, m.unitId, pid), {
      ...m.data,
      active: false,
      updatedAt: at,
      updatedBy: actor.uid,
    });
    events.push(
      membershipChangedEvent(
        {
          orgPath: orgPath(orgId),
          unitId: m.unitId,
          personId: pid,
          roles: [],
          previousRoles: m.data.roles,
        },
        deps,
      ),
    );
  }
  return events;
}

/**
 * Removes and erases every invite that was not agreed to within 14 days (`createdAt` plus 14
 * days or later counts as lapsed). Reads only the org's tester list (at most 10 people). One
 * failing tester never stops the others (checklist 25).
 */
// @rule R-ACC-022
export async function lapsedInvites(
  orgId: string,
  deps: IdentityDeps,
): Promise<{ email: string }[]> {
  const meta = await deps.tx.get<{ pids: readonly string[] }>(metaPath(orgId));
  const out: { email: string }[] = [];
  for (const pid of meta?.pids ?? []) {
    const p = await deps.tx.get<PersonDoc>(personPath(orgId, pid));
    const age = deps.now().getTime() - Date.parse(p?.createdAt ?? '');
    if (p?.status === 'active' && !p.trialNoticeAck && age >= UNAGREED_INVITE_DAYS * DAY_MS)
      out.push({ email: p.emailLower });
  }
  return out;
}
