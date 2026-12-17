import { ApiError } from '../errors';
import type { CallableName, Input, Output, TesterRow } from '../types';
import type { MockState } from './state';

/** The trial notice version the mock server accepts (the real one is `trial-v1`). */
export const MOCK_NOTICE_VERSION = 'trial-v1';

/** Generated test people only (example.edu-style, never a real address). */
export function seedTesters(now: number): TesterRow[] {
  const day = 86_400_000;
  const row = (n: number, agreed: boolean): TesterRow => ({
    pid: `t${n}`,
    email: `tester${n}@sdsu.edu`,
    roles: [{ unitId: 'u1', roles: [n === 2 ? 'host' : 'worker'] }],
    agreed,
    agreedAt: agreed ? new Date(now - day).toISOString() : null,
    consentRecordedAt: new Date(now - 3 * day).toISOString().slice(0, 10),
    invitedAt: new Date(now - 3 * day).toISOString(),
  });
  return [row(1, true), row(2, false)];
}

const EXEMPT: readonly CallableName[] = ['trial.acknowledge', 'devices.unregister'];

/** What the real server does before any callable: the notice first, then the phone code (R-ACC-020). */
export function trialGuard(state: MockState, name: CallableName): void {
  if (name.startsWith('trialAdmin.') || EXEMPT.includes(name)) return;
  if (state.trial.ackRequired) throw new ApiError('TRIAL_NOTICE_REQUIRED');
  if (state.trial.phoneRequired) throw new ApiError('MFA_REQUIRED');
}

export function acknowledge(state: MockState, input: Input<'trial.acknowledge'>) {
  if (input.textVersion !== MOCK_NOTICE_VERSION) throw new ApiError('INVALID_INPUT');
  state.trial.ackRequired = false;
  return {};
}

export function list(state: MockState, now: number): Output<'trialAdmin.list'> {
  return {
    testers: state.trial.testers,
    trialEndsAt: new Date(now + 90 * 86_400_000).toISOString(),
    timeZone: 'America/Los_Angeles',
  };
}

export function add(state: MockState, input: Input<'trialAdmin.add'>, now: number) {
  const email = input.email.trim().toLowerCase();
  if (!/^[a-z0-9._%+-]+@sdsu\.edu$/.test(email) || input.consentRecordedAt === '')
    throw new ApiError('INVALID_INPUT');
  const found = state.trial.testers.find((t) => t.email === email);
  if (found !== undefined) return { pid: found.pid, existing: true };
  if (state.trial.testers.length >= 10) throw new ApiError('INVALID_INPUT');
  const pid = `t${state.trial.testers.length + 1}`;
  const roles = input.grants.map((g) => ({ unitId: g.unitId, roles: [g.role] }));
  state.trial.testers.push({
    pid,
    email,
    roles,
    agreed: false,
    agreedAt: null,
    consentRecordedAt: input.consentRecordedAt,
    invitedAt: new Date(now).toISOString(),
  });
  return { pid, existing: false };
}

export function remove(state: MockState, input: Input<'trialAdmin.remove'>) {
  state.trial.testers = state.trial.testers.filter((t) => t.email !== input.email);
  return {};
}
