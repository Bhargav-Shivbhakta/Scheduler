import { describe, expect, it } from 'vitest';
import { list, unwrapList } from './index';
import type { AuditRecord } from './ports';
import { T0, codeOf, makeHarness, orgAdmin, rec, unitAdmin } from './testing.fakes';

const many = (n: number): AuditRecord[] =>
  Array.from({ length: n }, (_, i) =>
    rec(`r${String(i).padStart(3, '0')}`, {
      at: new Date(Date.parse(T0) + i * 1000).toISOString(),
    }),
  );
const ids = (items: readonly AuditRecord[]) => items.map((i) => i.id);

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
    const page = unwrapList(await list(orgAdmin, {}, deps));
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
