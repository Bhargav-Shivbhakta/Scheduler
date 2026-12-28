import { describe, expect, it } from 'vitest';
import { makeEvent } from './people';
import { membershipChangedEvent } from './index';

const deps = { newId: () => 'ev1', now: () => new Date('2027-03-01T10:00:00.000Z') };
const base = {
  orgPath: 'orgs/orgA',
  personId: 'pw1',
  unitId: 'u1',
  roles: ['host'],
  previousRoles: ['worker', 'host'],
} as const;
/** The fields of `membership.changed` in the Audit event catalog (checked together in apps/functions). */
const REQUIRED = ['active', 'orgId', 'personId', 'previousRoles', 'roles', 'unitId'];

describe('membershipChangedEvent', () => {
  it('[R-NOT-037] builds the cataloged payload, with both role lists, from an organization path', () => {
    const event = membershipChangedEvent(base, deps);
    expect(event).toEqual({
      id: 'ev1',
      type: 'membership.changed',
      at: '2027-03-01T10:00:00.000Z',
      payload: {
        orgId: 'orgA',
        unitId: 'u1',
        personId: 'pw1',
        roles: ['host'],
        previousRoles: ['worker', 'host'],
        active: true,
      },
    });
    expect(Object.keys(event.payload).sort()).toEqual(REQUIRED);
  });

  it('[R-NOT-037] a closed membership has no roles and is inactive; an optional term is carried', () => {
    const closed = membershipChangedEvent(
      { ...base, roles: [], previousRoles: ['worker'], termId: 't1' },
      deps,
    );
    expect(closed.payload).toMatchObject({ active: false, roles: [], termId: 't1' });
  });
});

describe('membershipChangedEvent (refusals)', () => {
  it('[R-NOT-037] fails closed: a missing or wrong previousRoles, roles, path or ID is refused', () => {
    const bad = (over: Record<string, unknown>) => () =>
      membershipChangedEvent({ ...base, ...over } as never, deps);
    expect(bad({ previousRoles: undefined })).toThrow('previous roles');
    expect(bad({ previousRoles: 'worker' })).toThrow('previous roles');
    expect(bad({ previousRoles: ['janitor'] })).toThrow('previous roles');
    expect(bad({ roles: undefined })).toThrow('roles');
    expect(bad({ orgPath: 'orgs/orgA/units/u1' })).toThrow('organization path');
    expect(bad({ unitId: '../x' })).toThrow('person or unit');
    expect(bad({ termId: 7 })).toThrow('term');
  });

  it('[R-NOT-037] a raw membership.changed emit, or one without previousRoles, does not compile', () => {
    const withoutPrevious = { ...base, previousRoles: undefined };
    // @ts-expect-error `previousRoles` is required by the builder.
    expect(() => membershipChangedEvent(withoutPrevious, deps)).toThrow('previous roles');
    // @ts-expect-error the generic emitter refuses the type, so it cannot skip the builder.
    const raw = makeEvent(deps as never, 'membership.changed', {});
    expect(raw.type).toBe('membership.changed');
  });
});
