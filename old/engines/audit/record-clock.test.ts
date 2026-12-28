import { describe, expect, it } from 'vitest';
import { emit } from './index';
import { T0, codeOf, entryOf, makeHarness, recordSetup } from './testing.fakes';

describe('server clock', () => {
  it('[R-SEC-047] stores the injected clock time on entries and events', async () => {
    const { h, run } = recordSetup();
    await run(entryOf());
    await emit(h.tx, 'orgA', { type: 'a.b', payload: {} }, h.deps);
    h.tx.commit();
    expect(h.tx.at('orgs/orgA/audit/id001')?.at).toBe(T0);
    expect(h.tx.at('orgs/orgA/domainEvents/id002')?.at).toBe(T0);
  });

  it.each(['2026-01-05T10:00:00.000Z', '2020-01-01T00:00:00.000Z', 'now', 5, null, ''])(
    '[R-SEC-047] refuses a caller-supplied time (%j) on an entry and on an event',
    async (at) => {
      const { h, run } = recordSetup();
      expect(await codeOf(run(entryOf({ at })))).toBe('INVALID_INPUT');
      const event = { type: 'a.b', payload: {}, at } as never;
      expect(await codeOf(emit(h.tx, 'orgA', event, h.deps))).toBe('INVALID_INPUT');
      h.tx.commit();
      expect(h.tx.docs.size).toBe(0);
    },
  );

  it('[R-SEC-047] refuses a missing or broken clock instead of guessing a time', async () => {
    const h = makeHarness();
    const event = { type: 'a.b', payload: {} };
    for (const now of [undefined, () => 'x', () => new Date('nope')]) {
      const deps = { ...h.deps, now } as never;
      expect(await codeOf(emit(h.tx, 'orgA', event, deps))).toBe('INVALID_INPUT');
    }
  });
});
