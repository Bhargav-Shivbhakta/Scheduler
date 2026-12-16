import { describe, expect, it } from 'vitest';
import { emit } from './index';
import { T0, codeOf, makeHarness } from './testing.fakes';

const event = { type: 'slot.claimed', payload: { slotId: 's1', n: 1 } };
const deps = (h: ReturnType<typeof makeHarness>) => ({ ...h.deps, allowField: () => true });

describe('emit', () => {
  it('writes a new domain event with an empty processedBy list', async () => {
    const h = makeHarness();
    const id = await emit(h.tx, 'orgA', event, deps(h));
    h.tx.commit();
    expect(id).toBe('id001');
    expect(h.tx.at('orgs/orgA/domainEvents/id001')).toEqual({ ...event, at: T0, processedBy: [] });
  });

  it('[R-SEC-046] uses the deterministic ID when given and refuses a repeat so a retry never writes twice', async () => {
    const h = makeHarness();
    const d = deps(h);
    await emit(h.tx, 'orgA', event, d, 'evt-1');
    h.tx.commit();
    expect(h.tx.at('orgs/orgA/domainEvents/evt-1')).toBeDefined();
    expect(await codeOf(emit(h.tx, 'orgA', event, d, 'evt-1'))).toBe('ALREADY_EXISTS');
    expect(h.tx.docs.size).toBe(1);
  });

  it('[R-PRV-023] never carries a deny-listed key in its payload', async () => {
    const h = makeHarness();
    const bad = { ...event, payload: { who: { checkInCode: 'x', token: 'y' } } };
    expect(await codeOf(emit(h.tx, 'orgA', bad, deps(h)))).toBe('INVALID_INPUT');
  });
});

describe('emit: allow-list', () => {
  it('[R-PRV-023] requires an allow-list and refuses payload fields it does not allow', async () => {
    const h = makeHarness();
    const only = (p: string) => p === 'slotId';
    const strict = { ...h.deps, allowField: only };
    expect(await codeOf(emit(h.tx, 'orgA', event, strict))).toBe('INVALID_INPUT');
    const ok = { ...event, payload: { slotId: 's1' } };
    expect(await codeOf(emit(h.tx, 'orgA', ok, strict))).toBe('OK');
    const none = { newId: h.deps.newId, now: h.deps.now };
    expect(await codeOf(emit(h.tx, 'orgA', ok, none as never))).toBe('INVALID_INPUT');
  });
});

describe('emit: fail-closed input checks', () => {
  it.each([
    ['null', null],
    ['extra field', { ...event, id: 'x' }],
    ['bad type', { ...event, type: 'Slot Claimed' }],
    ['payload missing', { type: 'a.b' }],
    ['a caller-supplied time', { ...event, at: T0 }],
    ['payload an array', { ...event, payload: [] }],
  ])('rejects an event with %s', async (_name, bad) => {
    const h = makeHarness();
    expect(await codeOf(emit(h.tx, 'orgA', bad as never, deps(h)))).toBe('INVALID_INPUT');
    expect(await codeOf(emit(h.tx, 'a/b', event, deps(h)))).toBe('INVALID_INPUT');
  });
});
