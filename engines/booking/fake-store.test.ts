import { describe, expect, it } from 'vitest';
import { FakeStore } from './testing.store.fakes';

describe('FakeStore stays as strict as the real adapter', () => {
  it('listMemberships ignores documents whose path and data disagree', async () => {
    const s = new FakeStore();
    s.seedMember('orgs/o1/units/u1/memberships/p1', { roles: ['worker'] });
    s.seed('orgs/o1/units/u2/memberships/p1', { orgId: 'o1', personId: 'p9', roles: ['admin'] });
    s.seed('orgs/o1/units/u3/memberships/p1', { orgId: 'o2', personId: 'p1', roles: ['admin'] });
    const { tx } = s.begin();
    const found = await tx.listMemberships('o1', 'p1');
    expect(found.map((m) => m.unitId)).toEqual(['u1']);
  });

  it('refuses a set and a create on one path, in either order', () => {
    const path = 'orgs/o1/units/u1/events/e1/slots/s1';
    const a = new FakeStore().begin().tx;
    a.set(path, { n: 1 });
    expect(() => a.create(path, { n: 2 })).toThrow('DOUBLE_WRITE');
    const b = new FakeStore().begin().tx;
    b.create(path, { n: 1 });
    expect(() => b.set(path, { n: 2 })).toThrow('DOUBLE_WRITE');
  });
});
