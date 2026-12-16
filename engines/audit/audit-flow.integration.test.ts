import { describe, expect, it } from 'vitest';
import { emit, list, planPurge, record, recordRead, unwrapList } from './index';
import {
  T0,
  codeOf,
  disclosureOf,
  entryOf,
  makeHarness,
  orgAdmin,
  rec,
  unitAdmin,
  worker,
} from './testing.fakes';

describe('server clock across record, emit and read', () => {
  it('[R-SEC-047] every timestamp is the server clock; a caller-supplied time is refused', async () => {
    const h = makeHarness();
    const clock = new Date('2027-02-03T04:05:06.007Z');
    const deps = { ...h.deps, now: () => clock };
    await record(h.tx, 'orgA', entryOf(), deps);
    await emit(h.tx, 'orgA', { type: 'slot.claimed', payload: {} }, deps);
    await recordRead(h.tx, unitAdmin, 'orgs/orgA/units/u1/x', disclosureOf(), deps);
    h.tx.commit();
    const times = [...h.tx.docs.values()].map((d) => (d as { at: string }).at);
    expect(times).toEqual(Array(3).fill('2027-02-03T04:05:06.007Z'));
    const backdated = entryOf({ at: '2020-01-01T00:00:00.000Z' });
    expect(await codeOf(record(h.tx, 'orgA', backdated, deps))).toBe('INVALID_INPUT');
    const evt = { type: 'a.b', payload: {}, at: T0 };
    expect(await codeOf(emit(h.tx, 'orgA', evt, deps))).toBe('INVALID_INPUT');
    const stored = await Promise.all(
      [record(h.tx, 'orgA', entryOf(), { ...deps, now: () => new Date('x') })].map((p) =>
        codeOf(p),
      ),
    );
    expect(stored).toEqual(['INVALID_INPUT']);
  });
});

describe('disclosure records through list', () => {
  it('[R-PRV-025] a list call leaves a disclosure naming whose entries it returned', async () => {
    const h = makeHarness([rec('a1', { subjectIds: ['pw1'], categories: ['hours'] })]);
    unwrapList(await list(orgAdmin, {}, h.deps));
    h.tx.commit();
    const [logged] = [...h.tx.docs.values()] as Record<string, unknown>[];
    expect(logged).toMatchObject({
      action: 'read',
      subjectIds: ['pw1'],
      recipient: 'padmin',
      recipientKind: 'school_official',
      basis: 'school_official_duty',
      purpose: 'list',
      categories: ['hours'],
    });
  });
});

describe('refused list calls', () => {
  it('[R-SEC-048] a worker is refused, the denial entry survives the commit, then the error is thrown', async () => {
    const h = makeHarness([rec('a1')]);
    const result = await list(worker, { unitId: 'u1' }, h.deps);
    h.tx.commit();
    expect(h.tx.at('orgs/orgA/audit/id001')).toMatchObject({
      action: 'list.denied',
      actorId: 'pw1',
    });
    expect(() => unwrapList(result)).toThrow();
    expect(h.reader.calls).toEqual([]);
  });
});

describe('retention with holds and described categories', () => {
  const now = new Date('2027-01-01T00:00:00.000Z');
  const old = '2026-01-01T00:00:00.000Z';
  const policy = { retentionDays: { audit: 30, ratings: 400 } };

  it('[R-PRV-026] keeps held records and keeps entries as long as the records they describe', () => {
    const items = [
      { id: 'plain', category: 'audit', createdAt: old },
      { id: 'describes', category: 'audit', createdAt: old, categories: ['ratings'] },
      { id: 'held', category: 'audit', createdAt: old, subjectIds: ['pw1'] },
    ];
    const holds = [{ holdId: 'h1', subjectId: 'pw1' }];
    // 365 days old: the audit period (30) alone would purge `describes`; the ratings period (400) keeps it.
    expect(planPurge(policy, now, items, holds)).toEqual(['plain']);
    const shorter = { retentionDays: { audit: 30, ratings: 300 } };
    expect(planPurge(shorter, now, items, holds)).toEqual(['plain', 'describes']);
    expect(planPurge(shorter, now, items, [])).toEqual(['plain', 'describes', 'held']);
  });
});
