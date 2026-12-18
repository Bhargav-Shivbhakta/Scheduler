import { emailHmac, pepperCanary } from '@scheduler/engine-identity';
import { callableCode } from './identity-handlers';
import { MemoryRuntime, seedRuntime } from './memory-runtime.fakes';

export const AT = Date.parse('2026-01-05T10:00:00.000Z');
export const PEPPER = 'test-pepper-0123456789abcdef';
export const cfg = { pepper: PEPPER };
export const T = 'orgs/orgT';
export const UNIT = `${T}/units/u1`;

function trialPerson(rt: MemoryRuntime, pid: string, email: string, ack: boolean | 'old') {
  rt.put(`${T}/people/${pid}`, {
    emailLower: email,
    displayName: pid,
    samlSubject: null,
    authUid: `uid-${pid}`,
    status: 'active',
    orgAdmin: false,
    tokensValidAfter: new Date('2026-01-01T00:00:00Z'),
    lastActiveAt: new Date(AT - 60_000),
    trialNoticeAck: ack
      ? { version: ack === 'old' ? 'trial-v1' : 'trial-v2', at: '2026-01-04T00:00:00.000Z' }
      : null,
    createdAt: 'x',
    updatedAt: 'x',
    updatedBy: 'x',
  });
  rt.put(`${T}/emailIndex/${emailHmac(PEPPER, email)}`, { pid });
}
function trialMember(rt: MemoryRuntime, pid: string, roles: string[]) {
  const workerAccess = {
    startsAt: '2026-01-01T00:00:00.000Z',
    endsAt: '2027-03-31T00:00:00.000Z',
    kind: 'term',
    termIds: [],
    setBy: 'coordinator',
    noticeSentFor: null,
  };
  const access = roles.includes('worker') ? { workerAccess } : {};
  rt.put(`${UNIT}/memberships/${pid}`, {
    orgId: 'orgT',
    personId: pid,
    roles,
    active: true,
    ...access,
  });
}
const token = (rt: MemoryRuntime, name: string, pid: string, authAgoSec = 60) =>
  rt.tokens.set(name, {
    uid: `uid-${pid}`,
    authTime: AT / 1000 - authAgoSec,
    orgId: 'orgT',
    pid,
    tenantId: 'sdsu-trial',
    secondFactor: 'phone',
  });

function seedOrg(rt: MemoryRuntime): void {
  rt.put(T, {
    slug: 'sdsu-trial',
    ssoTenantId: 'sdsu-trial',
    ssoProviderId: '',
    ssoSubjectAttribute: '',
    status: 'active',
    kind: 'trial',
    signInMode: 'trial_sdsu',
    trialStartsAt: new Date('2026-01-01T00:00:00Z'),
    trialEndsAt: new Date('2026-03-31T07:00:00Z'),
    surveysEnabled: false,
    scoreEnabled: false,
    overCapRequestsEnabled: false,
    operatorName: 'Test Operator',
    privacyContact: 'privacy@example.test',
    trialGate: { chairNotifiedAt: '2026-01-02', shadowConfirmedAt: '2026-01-02' },
  });
  rt.put(UNIT, { name: 'Unit', status: 'active', createdAt: 'x', updatedAt: 'x', updatedBy: 'x' });
  rt.put(`${T}/terms/t1`, { name: 'Spring' });
  rt.put('system/trialGate', {
    purgeRehearsedAt: '2026-01-03',
    dataAccessLogsOnAt: '2026-01-03',
    ownerListSetAt: '2026-01-03',
  });
  rt.put('system/platformOwners', {
    uids: ['owner'],
    testerEmailHmacs: [emailHmac(PEPPER, 'owner.me@sdsu.edu')],
    pepperCanary: pepperCanary(PEPPER),
  });
}

function seedPeople(rt: MemoryRuntime): void {
  trialPerson(rt, 'coord', 'coord@sdsu.edu', true);
  trialMember(rt, 'coord', ['unit_admin']);
  trialPerson(rt, 'prof', 'prof@sdsu.edu', true);
  trialMember(rt, 'prof', ['host']);
  trialPerson(rt, 'profold', 'profold@sdsu.edu', 'old');
  trialMember(rt, 'profold', ['host']);
  trialPerson(rt, 'isa', 'isa@sdsu.edu', true);
  trialMember(rt, 'isa', ['worker']);
  trialPerson(rt, 'fresh', 'fresh@sdsu.edu', false);
  trialMember(rt, 'fresh', ['worker']);
  // The trial admin needs a phone second factor (T-83); the generic owner token has a TOTP one.
  rt.tokens.set('tOwnerTotp', {
    ...(rt.tokens.get('tOwner') as object),
    secondFactor: 'totp',
  } as never);
  rt.tokens.set('tOwner', {
    ...(rt.tokens.get('tOwner') as object),
    secondFactor: 'phone',
  } as never);
  rt.tokens.set('tOwnerOld', {
    uid: 'owner',
    authTime: AT / 1000 - 7200,
    secondFactor: 'phone',
    platformOwner: true,
  });
  for (const [t, p] of [
    ['tCoord', 'coord'],
    ['tProf', 'prof'],
    ['tProfOld', 'profold'],
    ['tIsa', 'isa'],
    ['tFresh', 'fresh'],
  ] as const)
    token(rt, t, p);
}

/** A runtime with the generic orgs plus one trial org: a coordinator, a host, an ISA and a person who has not agreed yet. */
export function trialRuntime(): MemoryRuntime {
  const rt = new MemoryRuntime();
  rt.env = { TRIAL_LINK_PEPPER: PEPPER };
  seedRuntime(rt);
  seedOrg(rt);
  seedPeople(rt);
  return rt;
}

export const codeOf = async (p: Promise<unknown>) => {
  try {
    await p;
  } catch (e) {
    const c = callableCode(e);
    return `${c.code}:${c.appCode ?? ''}`;
  }
  return 'ok';
};
export const auditsOf = (rt: MemoryRuntime, action: string) =>
  [...rt.docs].filter(
    ([k, v]) => k.includes('/audit/') && (v as { action?: string }).action === action,
  );
