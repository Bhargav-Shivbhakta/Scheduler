import { describe, expect, it } from 'vitest';
import { T0, codeOf, entryOf, recordSetup } from './testing.fakes';

describe('record', () => {
  it('writes a new document under the organization with the unit it sits in', async () => {
    const { h, run } = recordSetup();
    const extra = { before: { state: 'open' }, after: { state: 'assigned' }, reason: 'claim' };
    const id = await run(entryOf(extra));
    h.tx.commit();
    expect(id).toBe('id001');
    expect(h.tx.at('orgs/orgA/audit/id001')).toEqual({
      ...entryOf(extra),
      unitId: 'u1',
      at: T0,
    });
  });

  it('stores unitId null for organization-level targets and omits absent fields', async () => {
    const { h, run } = recordSetup();
    await run(entryOf({ target: 'orgs/orgA/people/p1' }));
    await run(entryOf({ target: 'orgs/orgA/units' }));
    h.tx.commit();
    expect(h.tx.at('orgs/orgA/audit/id001')).toEqual({
      actorId: 'pu1',
      action: 'slot.claimed',
      target: 'orgs/orgA/people/p1',
      unitId: null,
      at: T0,
    });
    expect(h.tx.at('orgs/orgA/audit/id002')?.unitId).toBeNull();
  });

  it('writes nothing until the transaction commits, and nothing after a rollback', async () => {
    const { h, run } = recordSetup();
    await run(entryOf());
    expect(h.tx.docs.size).toBe(0);
    h.tx.rollback();
    h.tx.commit();
    expect(h.tx.docs.size).toBe(0);
  });
});

describe('record: append-only', () => {
  it('[R-SEC-031] [R-SEC-046] a repeated deterministic ID is refused and the entry is unchanged', async () => {
    const { h, run } = recordSetup();
    await run(entryOf(), 'claim-1');
    h.tx.commit();
    const before = structuredClone(h.tx.at('orgs/orgA/audit/claim-1'));
    expect(await codeOf(run(entryOf({ action: 'slot.dropped' }), 'claim-1'))).toBe(
      'ALREADY_EXISTS',
    );
    h.tx.commit();
    expect(h.tx.at('orgs/orgA/audit/claim-1')).toEqual(before);
  });

  it('[R-SEC-031] [R-SEC-046] the store write is create-only and cannot replace an entry', async () => {
    const { h, run } = recordSetup();
    await run(entryOf());
    h.tx.commit();
    h.tx.create('orgs/orgA/audit/id001', { action: 'overwritten' });
    expect(() => h.tx.commit()).toThrow('ALREADY_EXISTS');
    expect(h.tx.at('orgs/orgA/audit/id001')?.action).toBe('slot.claimed');
  });
});
