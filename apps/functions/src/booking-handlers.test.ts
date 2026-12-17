import { BookingError } from '@scheduler/engine-booking';
import type { BookingRuntime } from '@scheduler/engine-booking';
import { membershipChangedEvent } from '@scheduler/engine-identity';
import type { UnitRole } from '@scheduler/engine-identity';
import { describe, expect, it } from 'vitest';
import {
  bookingCallableCode,
  consumeDomainEvent,
  eventAssignments,
  eventHostSlots,
  slotsClaim,
  slotsClaimAny,
  unitDrops,
} from './booking-handlers';
import type { BookingRuntimes } from './booking-handlers';

/** A runtime whose transactions fail at once, naming the first document the engine reads. */
function probe() {
  const calls: string[] = [];
  const runtime: BookingRuntime = {
    transact: (fn) =>
      fn({
        tx: {
          get: (path: string) => {
            calls.push(path);
            // A removal first looks for its saved plan (none yet), then reads the person's bookings.
            if (path.includes('/removalPlans/')) return Promise.resolve(undefined);
            return Promise.reject(new Error('stop'));
          },
          list: (path: string) => {
            calls.push(path);
            return Promise.reject(new Error('stop'));
          },
        } as never,
        auditTx: undefined as never,
        now: () => new Date(0),
        newId: () => 'x',
      }),
    snapshot: (fn) =>
      fn({
        get: () => Promise.resolve(undefined),
        listAll: () => Promise.resolve([]),
        now: () => new Date(0),
      }),
    isContention: () => false,
    sleep: () => Promise.resolve(),
    random: () => 0.5,
  };
  return { runtime, calls };
}

describe('bookingCallableCode', () => {
  it('maps typed refusals to callable codes and keeps the reason', () => {
    const out = bookingCallableCode(new BookingError('SLOT_TAKEN', 'taken.', 'HOLD_BY_OTHER'));
    expect(out).toMatchObject({
      code: 'already-exists',
      appCode: 'SLOT_TAKEN',
      reason: 'HOLD_BY_OTHER',
    });
    expect(bookingCallableCode(new BookingError('BUSY_RETRY', 'busy.')).code).toBe('aborted');
  });

  it('never shows a stored-record failure or an unknown error to the caller', () => {
    const bad = bookingCallableCode(
      new BookingError('RECORD_INVALID', 'The stored slot record is not valid.'),
    );
    expect(bad).toMatchObject({ code: 'internal', message: 'Something went wrong. Try again.' });
    expect(bookingCallableCode(new Error('secret detail'))).toMatchObject({ code: 'internal' });
  });
});

describe('consumeDomainEvent', () => {
  it('routes event changes and cancellations to the change consumer', async () => {
    for (const type of ['event.changed', 'event.cancelling']) {
      const { runtime, calls } = probe();
      const path = 'orgs/o1/units/u1/events/e1';
      await expect(
        consumeDomainEvent('o1', 'd1', { type, payload: { path, version: 3 } }, runtime),
      ).rejects.toThrow();
      expect(calls[0]).toContain(path);
    }
  });

  it('routes a person leaving a unit to the roster release and ignores everything else', async () => {
    const { runtime, calls } = probe();
    const payload = { personId: 'p1', unitId: 'u1', active: false, previousRoles: ['worker'] };
    await expect(
      consumeDomainEvent('o1', 'd2', { type: 'membership.changed', payload }, runtime),
    ).rejects.toThrow();
    expect(calls.at(-1)).toContain('orgs/o1/people/p1');
  });
});

describe('consumeDomainEvent (no role lost)', () => {
  it('ignores a membership change that loses no worker role, and everything else', async () => {
    const payload = { personId: 'p1', unitId: 'u1', active: false, previousRoles: ['worker'] };
    const quiet = probe();
    const demoted = { ...payload, active: true, roles: ['host'] };
    await expect(
      consumeDomainEvent(
        'o1',
        'd4',
        { type: 'membership.changed', payload: demoted },
        probe().runtime,
      ),
    ).rejects.toThrow();
    for (const doc of [
      { type: 'membership.changed', payload: { ...payload, active: true } },
      { type: 'membership.changed', payload: { ...payload, previousRoles: [], roles: ['host'] } },
      { type: 'membership.changed', payload: { ...payload, previousRoles: undefined } },
      { type: 'membership.changed', payload: { ...payload, active: true, roles: ['worker'] } },
      { type: 'person.added', payload: {} },
      { type: 'membership.changed' },
      {},
    ])
      expect(await consumeDomainEvent('o1', 'd3', doc, quiet.runtime)).toBe('ignored');
    expect(quiet.calls).toEqual([]);
  });
});

describe('membership.changed as Identity emits it (T-37)', () => {
  const deps = { newId: () => 'ev1', now: () => new Date(0) };
  const change = (roles: UnitRole[], previousRoles: UnitRole[]) =>
    membershipChangedEvent(
      { orgPath: 'orgs/o1', unitId: 'u1', personId: 'p1', roles, previousRoles },
      deps,
    );

  it('releases when the full roles list no longer has worker, and keeps slots when it does', async () => {
    const lost = probe();
    const event = change(['host', 'unit_admin'], ['worker', 'unit_admin']);
    await expect(consumeDomainEvent('o1', 'd5', event, lost.runtime)).rejects.toThrow();
    expect(lost.calls.at(-1)).toContain('orgs/o1/people/p1');
    const kept = probe();
    const still = change(['worker', 'unit_admin'], ['unit_admin']);
    expect(await consumeDomainEvent('o1', 'd6', still, kept.runtime)).toBe('ignored');
    expect(kept.calls).toEqual([]);
  });
});

describe('slot callables', () => {
  it('refuse a request that is not exactly one slot path, before touching anything', async () => {
    const rt = { identity: { transact: () => Promise.resolve({}) }, booking: probe().runtime };
    for (const bad of [undefined, {}, { slotPath: 5 }, { slotPath: 'a', extra: 1 }, []])
      await expect(slotsClaim('t', bad, rt as unknown as BookingRuntimes)).rejects.toThrow(
        'The request is not valid.',
      );
  });

  it('refuse a claimAny or admin-read request that is not exactly its one path field', async () => {
    const rt = {
      identity: { transact: () => Promise.resolve({}) },
      booking: probe().runtime,
    } as unknown as BookingRuntimes;
    for (const bad of [
      undefined,
      {},
      { eventPath: 5 },
      { eventPath: 'a', x: 1 },
      { slotPath: 'a' },
    ]) {
      await expect(slotsClaimAny('t', bad, rt)).rejects.toThrow('The request is not valid.');
      await expect(eventAssignments('t', bad, rt)).rejects.toThrow('The request is not valid.');
      await expect(eventHostSlots('t', bad, rt)).rejects.toThrow('The request is not valid.');
    }
    await expect(unitDrops('t', { eventPath: 'a' }, rt)).rejects.toThrow(
      'The request is not valid.',
    );
  });
});
