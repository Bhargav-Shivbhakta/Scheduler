import { describe, expect, it } from 'vitest';
import { list, unwrapList, type AuditFilter } from './index';
import type { AuditRecord } from './ports';
import { T0, codeOf, makeHarness, orgAdmin, rec } from './testing.fakes';

const many = (n: number): AuditRecord[] =>
  Array.from({ length: n }, (_, i) =>
    rec(`r${String(i).padStart(3, '0')}`, {
      at: new Date(Date.parse(T0) + i * 1000).toISOString(),
    }),
  );
const ids = (items: readonly AuditRecord[]) => items.map((i) => i.id);
const t1 = '2026-01-01T00:00:00.000Z';
const page = async (...args: Parameters<typeof list>) => unwrapList(await list(...args));

describe('list: paging', () => {
  it('lists newest first and pages with a cursor, 50 by default', async () => {
    const h = makeHarness(many(120));
    const first = await page(orgAdmin, {}, h.deps);
    expect(first.items).toHaveLength(50);
    expect(first.items[0]?.id).toBe('r119');
    const second = await page(orgAdmin, { cursor: first.nextCursor as string }, h.deps);
    expect(second.items[0]?.id).toBe('r069');
    const third = await page(orgAdmin, { cursor: second.nextCursor as string }, h.deps);
    expect(third.items).toHaveLength(20);
    expect(third.nextCursor).toBeUndefined();
    expect(third.items.at(-1)?.id).toBe('r000');
  });

  it('allows a page size of 1 to 100 and no more', async () => {
    const h = makeHarness(many(120));
    expect((await page(orgAdmin, { pageSize: 100 }, h.deps)).items).toHaveLength(100);
    expect((await page(orgAdmin, { pageSize: 1 }, h.deps)).items).toHaveLength(1);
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
    const run = async (f: AuditFilter) => ids((await page(orgAdmin, f, h.deps)).items);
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
