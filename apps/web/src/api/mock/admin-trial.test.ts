import { expect, it } from 'vitest';
import { as, code } from './admin-test-kit';

const add = {
  email: 'tester.three@example.edu',
  grants: [{ unitId: 'u1', role: 'worker' as const }],
  consentRecordedAt: '2026-12-16',
};

it('[R-UX-093] only the platform owner, and only in a trial organization, can list testers', async () => {
  expect(await code(as('owner', 'trial').call('trialAdmin.list', {}))).toBe('OK');
  expect(await code(as('coordinator', 'trial').call('trialAdmin.list', {}))).toBe('NOT_AUTHORIZED');
  expect(await code(as('orgadmin', 'trial').call('trialAdmin.list', {}))).toBe('NOT_AUTHORIZED');
});

it('[R-UX-093] a live or demo organization refuses tester management with NOT_TRIAL_ORG', async () => {
  const live = as('owner');
  live.state.admin.who = {
    ...(live.state.admin.who ?? ({} as never)),
    orgKind: 'live',
    roles: ['platform_owner'],
  };
  expect(await code(live.call('trialAdmin.list', {}))).toBe('NOT_TRIAL_ORG');
  expect(await code(live.call('trialAdmin.add', add))).toBe('NOT_TRIAL_ORG');
});

it('[R-UX-093] an invite needs the consent date, a university address and an open gate', async () => {
  const s = as('owner', 'trial');
  expect(await code(s.call('trialAdmin.add', { ...add, consentRecordedAt: '' }))).toBe(
    'INVALID_INPUT',
  );
  expect(await code(s.call('trialAdmin.add', { ...add, email: 'x@gmail.example' }))).toBe(
    'EMAIL_DOMAIN_NOT_ALLOWED',
  );
  expect(await code(s.call('trialAdmin.add', add))).toBe('OK');
  const out = (await s.call('trialAdmin.list', {})) as {
    testers: { email: string; agreedAt: string | null }[];
  };
  expect(out.testers.find((t) => t.email === add.email)?.agreedAt).toBeNull();
  const closed = as('owner', 'trial', ['gateIncomplete']);
  expect(await code(closed.call('trialAdmin.add', add))).toBe('TRIAL_GATE_INCOMPLETE');
});

it('[R-UX-093] the owner can be a worker only: host and department admin are refused', async () => {
  const s = as('owner', 'trial');
  const own = 'owner.tester@example.edu';
  expect(
    await code(
      s.call('trialAdmin.add', {
        ...add,
        email: own,
        grants: [{ unitId: 'u1', role: 'unit_admin' }],
      }),
    ),
  ).toBe('OWNER_ONLY_WORKER');
  expect(
    await code(
      s.call('trialAdmin.add', { ...add, email: own, grants: [{ unitId: 'u1', role: 'host' }] }),
    ),
  ).toBe('OWNER_ONLY_WORKER');
  expect(await code(s.call('trialAdmin.add', { ...add, email: own }))).toBe('OK');
  expect(
    await code(
      s.call('trialAdmin.setRoles', { email: own, grants: [{ unitId: 'u1', role: 'unit_admin' }] }),
    ),
  ).toBe('OWNER_ONLY_WORKER');
});

it('[R-UX-093] removing a tester erases them and the audit names no one', async () => {
  const s = as('owner', 'trial');
  expect(
    await code(s.call('trialAdmin.remove', { email: 'tester.one@example.edu', erase: true })),
  ).toBe('OK');
  expect(
    await code(s.call('trialAdmin.remove', { email: 'tester.one@example.edu', erase: true })),
  ).toBe('NOT_FOUND');
  expect(s.state.admin.audit).toContain('trial.removed:Removed tester');
  expect(JSON.stringify(s.state.admin.audit)).not.toContain('tester.one');
});

it('[R-UX-093] at most 10 testers', async () => {
  const s = as('owner', 'trial');
  for (let i = 0; i < 8; i += 1)
    await s.call('trialAdmin.add', { ...add, email: `t${i}@example.edu` });
  expect(await code(s.call('trialAdmin.add', { ...add, email: 'one.more@example.edu' }))).toBe(
    'INVALID_INPUT',
  );
});
