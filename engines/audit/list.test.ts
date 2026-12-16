import { describe, expect, it } from 'vitest';
import { list, type AuditFilter, type ListDeps } from './index';
import type { AuditRecord } from './ports';
import { T0, codeOf, makeHarness, orgAdmin, rec, unitAdmin, worker } from './testing.fakes';

const many = (n: number): AuditRecord[] =>
  Array.from({ length: n }, (_, i) =>
    rec(`r${String(i).padStart(3, '0')}`, {
      at: new Date(Date.parse(T0) + i * 1000).toISOString(),
    }),
  );
const ids = (items: readonly AuditRecord[]) => items.map((i) => i.id);

const seeded = [rec('a1'), rec('a2', { unitId: 'u2', target: 'orgs/orgA/units/u2/x' })];

describe('list: who may call', () => {
  it('[R-SEC-031] the org admin lists the whole log without naming a unit', async () => {
    const h = makeHarness(seeded);
    const page = await list(orgAdmin, {}, h.deps);
    expect(ids(page.items).sort()).toEqual(['a1', 'a2']);
  });

  it('[R-SEC-031] the unit admin of that unit lists it, and only it', async () => {
    const h = makeHarness(seeded);
    const page = await list(unitAdmin, { unitId: 'u1' }, h.deps);
    expect(ids(page.items)).toEqual(['a1']);
    expect(h.reader.calls[0]?.query.unitId).toBe('u1');
  });
});

describe('list: who may not call', () => {
  it.each([
    ['a unit admin without naming a unit', unitAdmin, {}],
    ['a unit admin of another unit', unitAdmin, { unitId: 'u2' }],
    ['a worker of that unit', worker, { unitId: 'u1' }],
    ['a caller with no roles', { ...worker, units: {} }, { unitId: 'u1' }],
    [
      'an admin whose second factor is missing',
      { ...orgAdmin, oa: false, mfaRequired: true },
      { unitId: 'u1' },
    ],
    [
      'a unit admin from another organization',
      { ...unitAdmin, orgId: 'orgB', units: {} },
      { unitId: 'u1' },
    ],
  ])('[R-SEC-031] refuses %s, reads nothing and logs nothing', async (_n, ctx, filter) => {
    const h = makeHarness(seeded);
    expect(await codeOf(list(ctx, filter, h.deps))).toBe('PERMISSION_DENIED');
    h.tx.commit();
    expect(h.reader.calls).toEqual([]);
    expect(h.tx.docs.size).toBe(0);
  });

  it('refuses a caller whose roles are malformed', async () => {
    const h = makeHarness(seeded);
    const bad = { orgId: 'orgA', pid: 'p', oa: false } as never;
    expect(await codeOf(list(bad, { unitId: 'u1' }, h.deps))).toBe('INVALID_INPUT');
    expect(await codeOf(list(null as never, {}, h.deps))).toBe('INVALID_INPUT');
    expect(h.reader.calls).toEqual([]);
  });
});

describe('list: read logging', () => {
  it('[R-PRV-024] logs the list call itself as a read, in the same transaction', async () => {
    const h = makeHarness([rec('a1')]);
    await list(orgAdmin, {}, h.deps);
    await list(unitAdmin, { unitId: 'u1' }, h.deps);
    h.tx.commit();
    expect(h.tx.at('orgs/orgA/audit/id001')).toMatchObject({
      actorId: 'padmin',
      action: 'read',
      target: 'orgs/orgA/audit',
      unitId: null,
      reason: 'list audit log',
    });
    expect(h.tx.at('orgs/orgA/audit/id002')).toMatchObject({
      actorId: 'pu1',
      target: 'orgs/orgA/units/u1/audit',
      unitId: 'u1',
    });
  });

  it('[R-PRV-024] returns no entries when the read log cannot be written', async () => {
    const h = makeHarness([rec('a1')]);
    const deps: ListDeps = { ...h.deps, newId: () => 'bad/id' };
    expect(await codeOf(list(orgAdmin, {}, deps))).toBe('INVALID_INPUT');
    h.tx.commit();
    expect(h.tx.docs.size).toBe(0);
  });
});

const t1 = '2026-01-01T00:00:00.000Z';

describe('list: paging', () => {
  it('lists newest first and pages with a cursor, 50 by default', async () => {
    const h = makeHarness(many(120));
    const first = await list(orgAdmin, {}, h.deps);
    expect(first.items).toHaveLength(50);
    expect(first.items[0]?.id).toBe('r119');
    const second = await list(orgAdmin, { cursor: first.nextCursor as string }, h.deps);
    expect(second.items[0]?.id).toBe('r069');
    const third = await list(orgAdmin, { cursor: second.nextCursor as string }, h.deps);
    expect(third.items).toHaveLength(20);
    expect(third.nextCursor).toBeUndefined();
    expect(third.items.at(-1)?.id).toBe('r000');
  });

  it('allows a page size of 1 to 100 and no more', async () => {
    const h = makeHarness(many(120));
    expect((await list(orgAdmin, { pageSize: 100 }, h.deps)).items).toHaveLength(100);
    expect((await list(orgAdmin, { pageSize: 1 }, h.deps)).items).toHaveLength(1);
    for (const pageSize of [0, 101, 1.5, -1, '5', Number.NaN]) {
      const run = list(orgAdmin, { pageSize } as never, h.deps);
      expect(await codeOf(run)).toBe('INVALID_INPUT');
    }
  });
});

describe('list: filters', () => {
  it('filters by actor, action prefix and time range (from inclusive, to exclusive)', async () => {
    const h = makeHarness([
      rec('a1', { actorId: 'pa', action: 'slot.claimed', at: '2026-01-01T00:00:00.000Z' }),
      rec('a2', { actorId: 'pb', action: 'slot.dropped', at: '2026-01-02T00:00:00.000Z' }),
      rec('a3', { actorId: 'pa', action: 'read', at: '2026-01-03T00:00:00.000Z' }),
    ]);
    const run = async (f: AuditFilter) => ids((await list(orgAdmin, f, h.deps)).items);
    expect(await run({ actorId: 'pa' })).toEqual(['a3', 'a1']);
    expect(await run({ actionPrefix: 'slot.' })).toEqual(['a2', 'a1']);
    expect(await run({ actionPrefix: 'slot.dropped' })).toEqual(['a2']);
    expect(await run({ from: '2026-01-02T00:00:00.000Z' })).toEqual(['a3', 'a2']);
    expect(await run({ to: '2026-01-02T00:00:00.000Z' })).toEqual(['a1']);
    expect(await run({ from: '2026-01-02T00:00:00.000Z', to: '2026-01-03T00:00:00.000Z' })).toEqual(
      ['a2'],
    );
  });
});

describe('list: bad filters', () => {
  it.each<[string, unknown]>([
    ['null', null],
    ['an array', []],
    ['an unknown field', { orgId: 'orgB' }],
    ['a bad unit', { unitId: 'a/b' }],
    ['a bad actor', { actorId: '' }],
    ['a bad prefix', { actionPrefix: 'Slot' }],
    ['a prefix that is too long', { actionPrefix: 'a'.repeat(65) }],
    ['a bad start time', { from: '2026-01-01' }],
    ['a bad end time', { to: 5 }],
    ['an empty range', { from: t1, to: t1 }],
    ['a reversed range', { from: '2026-01-02T00:00:00.000Z', to: t1 }],
    ['an empty cursor', { cursor: '' }],
    ['a long cursor', { cursor: 'c'.repeat(513) }],
    ['a cursor that is not a string', { cursor: 5 }],
  ])('rejects a filter that is %s', async (_n, filter) => {
    const h = makeHarness([rec('a1')]);
    expect(await codeOf(list(orgAdmin, filter as AuditFilter, h.deps))).toBe('INVALID_INPUT');
    expect(h.reader.calls).toEqual([]);
  });
});

describe('list: fails closed on a bad reader', () => {
  const withPage = (page: unknown) => {
    const h = makeHarness();
    const reader = { query: () => Promise.resolve(page as never) };
    return { h, deps: { ...h.deps, reader } };
  };

  it('puts the newest first even when the reader does not, ties by ID', async () => {
    const { deps } = withPage({
      items: [rec('a', { at: '2026-01-01T00:00:00.000Z' }), rec('b'), rec('c')],
      nextCursor: 'next',
    });
    const page = await list(orgAdmin, {}, deps);
    expect(ids(page.items)).toEqual(['c', 'b', 'a']);
    expect(page.nextCursor).toBe('next');
  });

  it('refuses a page with more items than asked for or without items', async () => {
    const { deps } = withPage({ items: many(3) });
    expect(await codeOf(list(orgAdmin, { pageSize: 2 }, deps))).toBe('INVALID_INPUT');
    for (const bad of [{ items: 'x' }, null, {}]) {
      expect(await codeOf(list(orgAdmin, {}, withPage(bad).deps))).toBe('INVALID_INPUT');
    }
  });

  it('refuses entries of another unit when a unit was asked for', async () => {
    const { deps } = withPage({ items: [rec('a1'), rec('a2', { unitId: 'u2' })] });
    expect(await codeOf(list(unitAdmin, { unitId: 'u1' }, deps))).toBe('PERMISSION_DENIED');
    const orgLevel = withPage({ items: [rec('a3', { unitId: null })] }).deps;
    expect(await codeOf(list(unitAdmin, { unitId: 'u1' }, orgLevel))).toBe('PERMISSION_DENIED');
  });
});
