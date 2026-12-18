import { ApiError } from '../errors';
import { zonedToUtc } from '../../time';
import { OWNER_GATE_ITEMS, type Grant, type Input, type TesterRole } from '../types';
import { fail, record, requireRole } from './admin-guard';
import { MOCK_DOMAIN, OWNER_TESTER } from './admin-state';
import type { MockState } from './state';

const ROLES: readonly string[] = ['worker', 'host', 'unit_admin'];
const UNITS = [
  { id: 'u1', name: 'Computer Science' },
  { id: 'u2', name: 'Mathematics' },
];

/** Only the platform owner, and only in a trial organization (L3-2). */
function gate(s: MockState, what: string): void {
  requireRole(s, 'platform_owner', what);
  if (s.admin.who?.orgKind !== 'trial') fail('NOT_TRIAL_ORG');
}

function checkGrants(email: string, grants: readonly Grant[]): void {
  const known = (g: Grant) => ROLES.includes(g.role) && UNITS.some((u) => u.id === g.unitId);
  if (!Array.isArray(grants) || grants.length === 0 || !grants.every(known)) fail('INVALID_INPUT');
  if (email === OWNER_TESTER && grants.some((g) => g.role !== 'worker')) fail('OWNER_ONLY_WORKER');
}

const grouped = (grants: readonly Grant[]) =>
  UNITS.map((u) => ({
    unitId: u.id,
    roles: grants.filter((g) => g.unitId === u.id).map((g) => g.role as TesterRole),
  })).filter((g) => g.roles.length > 0);

export function list(s: MockState) {
  gate(s, 'trialAdmin.list');
  return {
    trialEndsAt: zonedToUtc(s.admin.trialEndsOn, '23:59', 'America/Los_Angeles'),
    timeZone: 'America/Los_Angeles',
    units: UNITS.map((u) => ({ ...u })),
    gate: s.admin.gate.map((g) => ({ ...g })),
    testers: s.admin.testers.map((t) => ({ ...t })),
  };
}

/** The trial setup checks still open, by key; an invite waits for all of them. */
const missing = (s: MockState): string[] => s.admin.gate.filter((g) => !g.done).map((g) => g.key);

export function add(s: MockState, i: Input<'trialAdmin.add'>, now: number) {
  gate(s, 'trialAdmin.add');
  const email = String(i.email).trim().toLowerCase();
  if (!email.endsWith(`@${MOCK_DOMAIN}`)) return fail('EMAIL_DOMAIN_NOT_ALLOWED');
  if (!/^\d{4}-\d{2}-\d{2}$/.test(i.consentRecordedAt)) return fail('INVALID_INPUT');
  checkGrants(email, i.grants);
  const have = s.admin.testers.find((t) => t.email === email);
  // A repeat invite changes nothing and says so (T2-017).
  if (have !== undefined) return { pid: have.pid, existing: true };
  const open = missing(s);
  if (open.length > 0) throw new ApiError('TRIAL_GATE_INCOMPLETE', { missing: open });
  if (s.admin.testers.length >= 10) return fail('INVALID_INPUT');
  const pid = `p-t${s.admin.testers.length + 1}`;
  s.admin.testers.push({
    pid,
    email,
    roles: grouped(i.grants),
    agreed: false,
    consentRecordedAt: i.consentRecordedAt,
    invitedAt: new Date(now).toISOString(),
  });
  record(s, 'trial.invite', 'tester');
  return { pid, existing: false };
}

export function setRoles(s: MockState, i: Input<'trialAdmin.setRoles'>) {
  gate(s, 'trialAdmin.setRoles');
  const t = s.admin.testers.find((x) => x.email === i.email);
  if (t === undefined) return fail('NOT_FOUND');
  checkGrants(i.email, i.grants);
  Object.assign(t, { roles: grouped(i.grants) });
  record(s, 'trial.roles', 'tester');
  return { changed: true };
}

/** Removal erases the person within 7 days; their name in audit entries reads "Removed tester" (L3-12). */
export function remove(s: MockState, i: Input<'trialAdmin.remove'>) {
  gate(s, 'trialAdmin.remove');
  const at = s.admin.testers.findIndex((x) => x.email === i.email);
  if (at < 0 || i.erase !== true) return fail('NOT_FOUND');
  s.admin.testers.splice(at, 1);
  record(s, 'trial.removed', 'Removed tester');
  return { removed: true };
}

/** The owner dates the two checks that are theirs: the chair told, and the parallel run confirmed. */
export function setGateDate(s: MockState, i: Input<'trialAdmin.setGateDate'>, now: number) {
  gate(s, 'trialAdmin.setGateDate');
  const key = Object.entries(OWNER_GATE_ITEMS).find(([, n]) => n === i.item)?.[0];
  const item = s.admin.gate.find((g) => g.key === key);
  if (item === undefined || !/^\d{4}-\d{2}-\d{2}$/.test(i.date)) return fail('INVALID_INPUT');
  if (Date.parse(`${i.date}T00:00:00Z`) > now + 86_400_000) return fail('DATE_OUT_OF_RANGE');
  Object.assign(item, { done: true, date: i.date });
  record(s, 'trial.gateDate', String(i.item));
  return { item: i.item, date: i.date };
}
