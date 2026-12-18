import { emailHmac } from './trial-email';
import { pepperCanary } from './trial-owner';
import { isTrialRefusal } from './trial-errors';
import { TRIAL_GATE_PATH } from './trial-gate';
import { allowPath, linkSendsPath } from './trial-link';
import { metaPath } from './trial-admin';
import type { RuntimeEnv } from './trial-org';
import { makeWorld, member, person, T0, type World } from './testing.fakes';

export const PEPPER = 'test-pepper-0123456789abcdef';
export const TENANT = 'sdsu-trial';
export const ORG = 'trialOrg';
export const STAGING: RuntimeEnv = {
  quartersEnv: 'staging',
  projectId: 'scheduler-9f248',
  stagingProjects: ['scheduler-9f248'],
  environmentKind: 'staging',
};
const DAY = 86_400_000;

/** A trial org that passes every gate item, with generated names only. */
export function trialOrgDoc(extra: object = {}): object {
  const t0 = Date.parse(T0);
  return {
    slug: 'sdsu-trial',
    ssoTenantId: TENANT,
    ssoProviderId: '',
    ssoSubjectAttribute: '',
    status: 'active',
    kind: 'trial',
    signInMode: 'trial_sdsu',
    allowedEmailDomain: 'sdsu.edu',
    microsoftTenantId: null,
    microsoftItApprovalRef: null,
    trialStartsAt: new Date(t0 - DAY),
    trialEndsAt: new Date(t0 + 90 * DAY),
    surveysEnabled: false,
    scoreEnabled: false,
    overCapRequestsEnabled: false,
    operatorName: 'Test Operator',
    privacyContact: 'privacy@example.test',
    trialGate: { chairNotifiedAt: '2026-01-02', shadowConfirmedAt: '2026-01-02' },
    ...extra,
  };
}

export function trialWorld(orgExtra: object = {}): World {
  const w = makeWorld();
  w.store.seed(`orgs/${ORG}`, trialOrgDoc(orgExtra));
  w.store.seed(`orgs/${ORG}/units/u1`, {
    name: 'Unit u1',
    status: 'active',
    createdAt: T0,
    updatedAt: T0,
    updatedBy: 's',
  });
  w.store.seed(TRIAL_GATE_PATH, {
    purgeRehearsedAt: '2026-01-03',
    dataAccessLogsOnAt: '2026-01-03',
    ownerListSetAt: '2026-01-03',
  });
  return w;
}

/** A listed tester: person, email index, allow-list entry and a membership. */
export function seedTester(
  w: World,
  pid: string,
  email: string,
  roles: string[] = ['worker'],
): void {
  person(w, ORG, pid, email);
  w.store.docs.delete(`orgs/${ORG}/emailIndex/${email}`);
  w.store.seed(`orgs/${ORG}/emailIndex/${emailHmac(PEPPER, email)}`, { pid });
  member(w, ORG, 'u1', pid, roles);
  w.store.seed(allowPath(ORG, emailHmac(PEPPER, email)), { pid, active: true, createdAt: T0 });
  const meta = w.store.docs.get(metaPath(ORG)) as { pids: string[] } | undefined;
  w.store.seed(metaPath(ORG), { pids: [...(meta?.pids ?? []), pid] });
}

/** Records a link send `ageMs` ago for an address. */
export function seedSend(w: World, email: string, ageMs: number): void {
  const at = Date.parse(T0) - ageMs;
  w.store.seed(linkSendsPath(ORG, emailHmac(PEPPER, email)), {
    sends: [at],
    lastSentAt: new Date(at).toISOString(),
    expiresAt: new Date(at + DAY),
  });
}

export const owner = { uid: 'owner' };
export const cfg = { pepper: PEPPER };
export const worker = [{ unitId: 'u1', role: 'worker' }];

/** The platform owners document, with the HMAC of the owner's own SDSU address. */
export function seedOwner(w: World): void {
  w.store.seed('system/platformOwners', {
    uids: ['owner'],
    testerEmailHmacs: [emailHmac(PEPPER, 'owner.me@sdsu.edu')],
    pepperCanary: pepperCanary(PEPPER),
  });
}

/** The error code of a refusal, with its detail, or `OK`. */
export async function codeOf(p: Promise<unknown>): Promise<string> {
  try {
    await p;
  } catch (e) {
    return isTrialRefusal(e)
      ? e.code + (e.detail === undefined ? '' : `:${e.detail}`)
      : ((e as { code?: string }).code ?? 'UNTYPED');
  }
  return 'OK';
}
