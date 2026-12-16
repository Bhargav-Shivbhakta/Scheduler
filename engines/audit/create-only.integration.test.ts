import { describe, expect, it } from 'vitest';
import { emit, record } from './index';
import { T0, codeOf, entryOf, makeHarness } from './testing.fakes';

const event = { type: 'slot.claimed', payload: { slotId: 's1' }, at: T0 };

describe('create-only writes across a retried operation', () => {
  it('[R-SEC-046] a retry with the same IDs fails with ALREADY_EXISTS and leaves both documents unchanged', async () => {
    const h = makeHarness();
    const deps = { newId: h.deps.newId, allowField: () => true };
    await record(h.tx, 'orgA', entryOf(), deps, 'op-1');
    await emit(h.tx, 'orgA', event, deps, 'op-1');
    h.tx.commit();
    const snapshot = structuredClone([...h.tx.docs]);
    const again = { ...entryOf({ action: 'slot.dropped' }) };
    expect(await codeOf(record(h.tx, 'orgA', again, deps, 'op-1'))).toBe('ALREADY_EXISTS');
    const changed = { ...event, type: 'slot.dropped' };
    expect(await codeOf(emit(h.tx, 'orgA', changed, deps, 'op-1'))).toBe('ALREADY_EXISTS');
    h.tx.commit();
    expect([...h.tx.docs]).toEqual(snapshot);
  });
});

describe('deny-list across entries and events', () => {
  it('[R-PRV-023] a denied key stops the entry and the event, and nothing reaches the store', async () => {
    const h = makeHarness();
    const deps = { newId: h.deps.newId, allowField: () => true };
    const bad = entryOf({ after: { Student_Id: 'x' } });
    expect(await codeOf(record(h.tx, 'orgA', bad, deps))).toBe('INVALID_INPUT');
    const evt = { ...event, payload: { nested: [{ 'check-in-code': 1, EMPLOYEE_ID: 2 }] } };
    expect(await codeOf(emit(h.tx, 'orgA', evt, deps))).toBe('INVALID_INPUT');
    h.tx.commit();
    expect(h.tx.docs.size).toBe(0);
  });
});
