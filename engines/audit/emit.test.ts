import { describe, expect, it } from 'vitest';
import { emit } from './index';
import { T0, codeOf, makeHarness } from './testing.fakes';

const event = { type: 'slot.claimed', payload: { slotId: 's1', n: 1 }, at: T0 };

describe('emit', () => {
  it('writes a new domain event with an empty processedBy list', async () => {
    const h = makeHarness();
    const id = await emit(h.tx, 'orgA', event, { newId: h.deps.newId });
    h.tx.commit();
    expect(id).toBe('id001');
    expect(h.tx.at('orgs/orgA/domainEvents/id001')).toEqual({ ...event, processedBy: [] });
  });

  it('[R-SEC-046] uses the deterministic ID when given and refuses a repeat so a retry never writes twice', async () => {
    const h = makeHarness();
    const deps = { newId: h.deps.newId };
    await emit(h.tx, 'orgA', event, deps, 'evt-1');
    h.tx.commit();
    expect(h.tx.at('orgs/orgA/domainEvents/evt-1')).toBeDefined();
    expect(await codeOf(emit(h.tx, 'orgA', event, deps, 'evt-1'))).toBe('ALREADY_EXISTS');
    expect(h.tx.docs.size).toBe(1);
  });

  it('[R-PRV-023] never carries a deny-listed key in its payload', async () => {
    const h = makeHarness();
    const bad = { ...event, payload: { who: { checkInCode: 'x', token: 'y' } } };
    expect(await codeOf(emit(h.tx, 'orgA', bad, h.deps))).toBe('INVALID_INPUT');
  });
});

describe('emit: fail-closed input checks', () => {
  it.each([
    ['null', null],
    ['extra field', { ...event, id: 'x' }],
    ['bad type', { ...event, type: 'Slot Claimed' }],
    ['payload missing', { type: 'a.b', at: T0 }],
    ['payload an array', { ...event, payload: [] }],
    ['bad time', { ...event, at: 'now' }],
  ])('rejects an event with %s', async (_name, bad) => {
    const h = makeHarness();
    expect(await codeOf(emit(h.tx, 'orgA', bad as never, h.deps))).toBe('INVALID_INPUT');
    expect(await codeOf(emit(h.tx, 'a/b', event, h.deps))).toBe('INVALID_INPUT');
  });
});
