import type { Grant, Input } from '../types';
import { fail, record, requireRole } from './admin-guard';
import { MOCK_DOMAIN, OWNER_TESTER } from './admin-state';
import type { MockState } from './state';

const ROLES = ['worker', 'host', 'unit_admin'];

/** Only the platform owner, and only in a trial organization (L3-2). */
function gate(s: MockState, what: string): void {
  requireRole(s, 'platform_owner', what);
  if (s.admin.who?.orgKind !== 'trial') fail('NOT_TRIAL_ORG');
}

function checkGrants(email: string, grants: readonly Grant[]): void {
  if (grants.some((g) => !ROLES.includes(g.role))) fail('INVALID_INPUT');
  if (email === OWNER_TESTER && grants.some((g) => g.role !== 'worker')) fail('OWNER_ONLY_WORKER');
}

export function list(s: MockState) {
  gate(s, 'trialAdmin.list');
  return {
    endsOn: s.admin.trialEndsOn,
    zone: 'America/Los_Angeles',
    testers: s.admin.testers.map((t) => ({ ...t })),
  };
}

export function add(s: MockState, i: Input<'trialAdmin.add'>) {
  gate(s, 'trialAdmin.add');
  const email = i.email.trim().toLowerCase();
  if (!email.endsWith(`@${MOCK_DOMAIN}`)) return fail('EMAIL_DOMAIN_NOT_ALLOWED');
  if (!/^\d{4}-\d{2}-\d{2}$/.test(i.consentRecordedAt)) return fail('INVALID_INPUT');
  if (s.admin.gateIncomplete) return fail('TRIAL_GATE_INCOMPLETE');
  if (s.admin.testers.length >= 10 || s.admin.testers.some((t) => t.email === email))
    return fail('INVALID_INPUT');
  checkGrants(email, i.grants);
  s.admin.testers.push({
    email,
    name: email.split('@')[0] ?? 'Tester',
    roles: [...i.grants],
    agreedAt: null,
  });
  record(s, 'trial.invite', 'tester');
  return { email };
}

export function setRoles(s: MockState, i: Input<'trialAdmin.setRoles'>) {
  gate(s, 'trialAdmin.setRoles');
  const t = s.admin.testers.find((x) => x.email === i.email);
  if (t === undefined) return fail('NOT_FOUND');
  checkGrants(i.email, i.grants);
  Object.assign(t, { roles: [...i.grants] });
  record(s, 'trial.roles', 'tester');
  return { email: i.email };
}

/** Removal erases the person within 7 days; their name in audit entries reads "Removed tester" (L3-12). */
export function remove(s: MockState, i: Input<'trialAdmin.remove'>) {
  gate(s, 'trialAdmin.remove');
  const at = s.admin.testers.findIndex((x) => x.email === i.email);
  if (at < 0 || i.erase !== true) return fail('NOT_FOUND');
  s.admin.testers.splice(at, 1);
  record(s, 'trial.removed', 'Removed tester');
  return { email: i.email };
}
