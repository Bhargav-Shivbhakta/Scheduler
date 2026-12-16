import { describe, expect, it } from 'vitest';
import { list, unwrapList } from './index';
import { codeOf, makeHarness, orgAdmin, rec, unitAdmin, worker } from './testing.fakes';

export const seeded = [rec('a1'), rec('a2', { unitId: 'u2', target: 'orgs/orgA/units/u2/x' })];
const ids = (r: Awaited<ReturnType<typeof list>>) => unwrapList(r).items.map((i) => i.id);

describe('list: who may call', () => {
  it('[R-SEC-031] the org admin lists the whole log without naming a unit', async () => {
    const h = makeHarness(seeded);
    expect(ids(await list(orgAdmin, {}, h.deps)).sort()).toEqual(['a1', 'a2']);
  });
});

describe('list: the denial persists', () => {
  it('[R-SEC-031] the unit admin of that unit lists it, and only it', async () => {
    const h = makeHarness(seeded);
    expect(ids(await list(unitAdmin, { unitId: 'u1' }, h.deps))).toEqual(['a1']);
    expect(h.reader.calls[0]?.query.unitId).toBe('u1');
  });
});

describe('list: refused calls write a denial entry', () => {
  const noRoles = { ...worker, units: {} };
  const noMfa = { ...orgAdmin, oa: false, mfaRequired: true };
  const otherOrg = { ...unitAdmin, orgId: 'orgB', units: {} };

  it.each([
    ['a unit admin without naming a unit', unitAdmin, {}, 'orgs/orgA/audit'],
    ['a unit admin of another unit', unitAdmin, { unitId: 'u2' }, 'orgs/orgA/units/u2/audit'],
    ['a worker of that unit', worker, { unitId: 'u1' }, 'orgs/orgA/units/u1/audit'],
    ['a caller with no roles', noRoles, { unitId: 'u1' }, 'orgs/orgA/units/u1/audit'],
    ['an admin without a second factor', noMfa, { unitId: 'u1' }, 'orgs/orgA/units/u1/audit'],
    [
      'a unit admin from another organization',
      otherOrg,
      { unitId: 'u1' },
      'orgs/orgB/units/u1/audit',
    ],
  ])(
    '[R-SEC-048] [R-SEC-031] %s: PERMISSION_DENIED result, nothing read, denial logged',
    async (_n, ctx, filter, target) => {
      const h = makeHarness(seeded);
      const result = await list(ctx, filter, h.deps);
      expect(result.ok).toBe(false);
      expect(await codeOf(Promise.resolve().then(() => unwrapList(result)))).toBe(
        'PERMISSION_DENIED',
      );
      h.tx.commit();
      expect(h.reader.calls).toEqual([]);
      expect([...h.tx.docs.values()]).toEqual([
        expect.objectContaining({
          actorId: ctx.pid,
          action: 'list.denied',
          target,
          at: '2026-01-05T10:00:00.000Z',
        }),
      ]);
    },
  );
});

describe('list: malformed calls', () => {
  it('[R-SEC-048] the denial entry is committed because the call returns instead of throwing', async () => {
    const h = makeHarness(seeded);
    // A transaction runner commits when its callback returns and rolls back when it throws.
    const run = async <T>(fn: () => Promise<T>): Promise<T> => {
      try {
        const out = await fn();
        h.tx.commit();
        return out;
      } catch (e) {
        h.tx.rollback();
        throw e;
      }
    };
    const result = await run(() => list(worker, { unitId: 'u1' }, h.deps));
    expect(h.tx.docs.size).toBe(1);
    expect(() => unwrapList(result)).toThrow('You do not have access to this.');
  });

  it('writes no denial for a malformed caller or filter, and throws INVALID_INPUT', async () => {
    const h = makeHarness(seeded);
    const bad = { orgId: 'orgA', pid: 'p', oa: false } as never;
    expect(await codeOf(list(bad, { unitId: 'u1' }, h.deps))).toBe('INVALID_INPUT');
    expect(await codeOf(list(null as never, {}, h.deps))).toBe('INVALID_INPUT');
    expect(await codeOf(list(worker, { pageSize: 0 }, h.deps))).toBe('INVALID_INPUT');
    h.tx.commit();
    expect(h.tx.docs.size).toBe(0);
    expect(h.reader.calls).toEqual([]);
  });

  it('fails when the denial entry itself cannot be written', async () => {
    const h = makeHarness(seeded);
    const deps = { ...h.deps, newId: () => 'bad/id' };
    expect(await codeOf(list(worker, { unitId: 'u1' }, deps))).toBe('INVALID_INPUT');
  });
});
