import { closeMembership } from '@scheduler/engine-identity';
import type { Ctx } from '@scheduler/engine-identity';
import { beforeEach, expect, it, vi } from 'vitest';
import { consumeDomainEvent } from './booking-handlers';
import { MemoryRuntime } from './memory-runtime.fakes';

const calls: unknown[][] = [];
vi.mock('@scheduler/engine-booking', async (original) => ({
  ...(await original<object>()),
  releaseAllForPerson: (...args: unknown[]) => {
    calls.push(args);
    return Promise.resolve({ released: 1, skipped: 0 });
  },
}));

const at = '2026-01-05T10:00:00.000Z';
const stamp = { createdAt: at, updatedAt: at, updatedBy: 'seed' };
const admin: Ctx = { orgId: 'o1', pid: 'admin1', oa: false, units: { u1: ['unit_admin'] } };
const UNIT_PATH = 'orgs/o1/units/u1';

/** Identity side of an Import roster removal: the same call Import's identity port makes. */
function removeFromRoster(termId: string, roles: string[] = ['worker']) {
  const rt = new MemoryRuntime();
  rt.put('orgs/o1/people/w1', {
    emailLower: 'w1@campus.test',
    displayName: 'w1',
    samlSubject: null,
    authUid: 'uid-w1',
    status: 'active',
    orgAdmin: false,
    tokensValidAfter: new Date('2026-01-01T00:00:00Z'),
    lastActiveAt: new Date('2026-01-05T09:00:00Z'),
    ...stamp,
  });
  rt.put(`${UNIT_PATH}/memberships/w1`, {
    orgId: 'o1',
    personId: 'w1',
    roles,
    active: true,
    ...stamp,
  });
  return rt.transact((d) => closeMembership(admin, UNIT_PATH, 'w1', { role: 'worker', termId }, d));
}
const consume = (id: string, event?: { type: string; payload: Record<string, unknown> }) =>
  consumeDomainEvent('o1', id, { type: event?.type, payload: event?.payload }, {} as never);

beforeEach(() => {
  calls.length = 0;
});

it('[R-IMP-021] a roster removal carries previousRoles and the term, so Booking releases the slots for that term', async () => {
  const written = await removeFromRoster('t1');
  const changed = written.events.find((e) => e.type === 'membership.changed');
  expect(changed?.payload).toMatchObject({ previousRoles: ['worker'], roles: [], termId: 't1' });
  expect(await consume('d1', changed)).toBe('applied');
  expect(calls).toHaveLength(1);
  expect(calls[0]?.slice(0, 2)).toEqual(['orgs/o1/people/w1', UNIT_PATH]);
  expect(calls[0]?.[3]).toEqual({ eventKey: 'd1', closedTermId: 't1' });
});
it('[R-IMP-021] with another role left the worker role is still lost, and the term still reaches Booking', async () => {
  const written = await removeFromRoster('t9', ['worker', 'host']);
  const changed = written.events.find((e) => e.type === 'membership.changed');
  expect(changed?.payload).toMatchObject({
    previousRoles: ['worker', 'host'],
    roles: ['host'],
    termId: 't9',
  });
  expect(await consume('d2', changed)).toBe('applied');
  expect(calls[0]?.[3]).toEqual({ eventKey: 'd2', closedTermId: 't9' });
});
it('[R-IMP-021] an event without previousRoles, the old shape, would release nothing: the builder never emits it', async () => {
  const written = await removeFromRoster('t1');
  const changed = written.events.find((e) => e.type === 'membership.changed');
  const old = {
    type: 'membership.changed',
    payload: { ...changed?.payload, previousRoles: undefined },
  };
  expect(await consume('d3', old)).toBe('ignored');
  expect(calls).toEqual([]);
  expect(changed?.payload).toHaveProperty('previousRoles');
});
