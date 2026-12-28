import { describe, expect, it } from 'vitest';
import { emit, recordRead } from './index';
import {
  codeOf,
  disclosureOf,
  entryOf,
  makeHarness,
  recordSetup,
  unitAdmin,
} from './testing.fakes';

/** A getter that answers differently every time it is read: the "getter probe". */
function flip<T>(first: T, later: T): () => T {
  let n = 0;
  return () => (n++ === 0 ? first : later);
}

describe('inputs are copied once before they are validated', () => {
  it('stores exactly the target that was validated, even if a getter changes its answer', async () => {
    const { h, run } = recordSetup();
    const probe = entryOf();
    Object.defineProperty(probe, 'target', {
      enumerable: true,
      get: flip('orgs/orgA/units/u1/events/e1', 'orgs/orgB/units/u9/events/e9'),
    });
    await run(probe);
    h.tx.commit();
    const stored = h.tx.at('orgs/orgA/audit/id001');
    expect(stored?.target).toBe('orgs/orgA/units/u1/events/e1');
    expect(stored?.unitId).toBe('u1');
  });
});

describe('inputs are copied once: nested values', () => {
  it('stores exactly the nested values that were validated', async () => {
    const { h, run } = recordSetup((p) => p === 'state');
    const after = {};
    Object.defineProperty(after, 'state', {
      enumerable: true,
      get: flip('open', 'x'.repeat(5000)),
    });
    const ids = [flip('pw1', 'a/b'), flip('pw2', 'c/d')];
    const subjectIds = ids.map((get) => ({ get }));
    const list: unknown[] = [];
    subjectIds.forEach(({ get }, i) => Object.defineProperty(list, i, { enumerable: true, get }));
    await run(entryOf({ after, subjectIds: list }));
    h.tx.commit();
    const stored = h.tx.at('orgs/orgA/audit/id001');
    expect(stored?.after).toEqual({ state: 'open' });
    expect(stored?.subjectIds).toEqual(['pw1', 'pw2']);
  });

  it('stores the event type that was validated', async () => {
    const h = makeHarness();
    const event = { payload: {} };
    Object.defineProperty(event, 'type', { enumerable: true, get: flip('a.b', 'Bad Type') });
    await emit(h.tx, 'orgA', event as never, h.deps);
    h.tx.commit();
    expect(h.tx.at('orgs/orgA/domainEvents/id001')?.type).toBe('a.b');
  });

  it('stores the disclosure that was validated', async () => {
    const h = makeHarness();
    const d = disclosureOf();
    Object.defineProperty(d, 'purpose', {
      enumerable: true,
      get: flip('review', 'anything I like'),
    });
    const target = 'orgs/orgA/units/u1/events/e1';
    await recordRead(h.tx, unitAdmin, target, d, h.deps);
    h.tx.commit();
    expect(h.tx.at('orgs/orgA/audit/id001')?.purpose).toBe('review');
  });
});

describe('inputs are copied once: later changes', () => {
  it('does not let the caller change a stored value afterwards', async () => {
    const { h, run } = recordSetup();
    const after = { state: 'open' };
    await run(entryOf({ after }));
    after.state = 'changed';
    h.tx.commit();
    expect(h.tx.at('orgs/orgA/audit/id001')?.after).toEqual({ state: 'open' });
  });
});

describe('size limits', () => {
  const big = (n: number) =>
    Object.fromEntries(Array.from({ length: n }, (_, i) => [`k${i}`, 'x'.repeat(900)]));

  it('refuses an entry whose stored form is over 64 KB, and accepts one just under it', async () => {
    const { run } = recordSetup();
    expect(await codeOf(run(entryOf({ after: big(80) })))).toBe('INVALID_INPUT');
    expect(await codeOf(run(entryOf({ after: big(60) })))).toBe('OK');
  });

  it('refuses an event whose stored form is over 64 KB', async () => {
    const h = makeHarness();
    const event = { type: 'a.b', payload: big(80) };
    expect(await codeOf(emit(h.tx, 'orgA', event, h.deps))).toBe('INVALID_INPUT');
  });

  it('refuses a key over 128 characters and accepts one of exactly 128', async () => {
    const { run } = recordSetup();
    const key = (n: number) => ({ after: { ['k'.repeat(n)]: 1 } });
    expect(await codeOf(run(entryOf(key(129))))).toBe('INVALID_INPUT');
    expect(await codeOf(run(entryOf(key(128))))).toBe('OK');
  });
});
