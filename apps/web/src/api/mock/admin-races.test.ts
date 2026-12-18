import { expect, it } from 'vitest';
import { as, code, U1 } from './admin-test-kit';

const R1 = `${U1}/overcapRequests/r1`;
const approve = {
  kind: 'approve',
  coordinatorConfirmed: true,
  textVersion: 'coordinator-v1',
} as const;
const decline = { kind: 'decline', reason: 'staffing' } as const;

it('[R-UX-090] race 1: two coordinators decide one over-20 request; the second one sees a changed version, then that it is decided', async () => {
  const s = as('coordinator');
  await s.call('overcap.decide', { requestPath: R1, decision: approve, version: 1 });
  // The second coordinator still holds version 1: the version is checked before the state.
  expect(
    await code(s.call('overcap.decide', { requestPath: R1, decision: decline, version: 1 })),
  ).toBe('VERSION_CONFLICT');
  // After a reload they hold the new version and learn it is already decided.
  expect(
    await code(s.call('overcap.decide', { requestPath: R1, decision: decline, version: 2 })),
  ).toBe('REQUEST_NOT_PENDING');
});

it('[R-UX-088] race 2: two coordinators change one access window; the second gets VERSION_CONFLICT with the current dates and nothing is overwritten', async () => {
  const s = as('coordinator');
  const m = s.state.admin.members.find((x) => x.kind === 'temporary' && x.unitId === 'u1');
  const input = {
    unitPath: U1,
    personId: m?.personId ?? '',
    reason: 'more_work',
    version: m?.version ?? 0,
  };
  await s.call('access.extend', { ...input, newEndsOn: '2027-03-01' });
  const lost = await s
    .call('access.extend', { ...input, newEndsOn: '2027-03-02' })
    .catch((e: unknown) => e);
  expect(lost).toMatchObject({
    code: 'VERSION_CONFLICT',
    details: { currentEnd: expect.any(String) },
  });
  // The first coordinator's end (March 1, exclusive end March 2) stands.
  expect(m?.endsAt).toBe('2027-03-02T08:00:00.000Z');
});

it('[R-UX-091] race 3: two coordinators decide one walk-in; the second gets ALREADY_DECIDED and the first decision stands', async () => {
  const s = as('coordinator');
  const sub = `${U1}/substitutions/e1_s1`;
  const one = {
    subPath: sub,
    decision: 'decline',
    originalAbsent: false,
    reasonCode: 'decline_other',
  } as const;
  await s.call('attendance.decideSubstitution', one);
  expect(
    await code(
      s.call('attendance.decideSubstitution', {
        ...one,
        decision: 'approve',
        reasonCode: 'approve_covered',
      }),
    ),
  ).toBe('ALREADY_DECIDED');
  expect(s.state.admin.audit.filter((a) => a.startsWith('walkin.')).length).toBe(1);
});
