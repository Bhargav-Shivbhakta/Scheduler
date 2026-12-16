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
      basis: 'legitimate_educational_interest',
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
    const at = (id: string) => `orgs/orgA/audit/${id}`;
    const items = [
      {
        path: at('plain'),
        category: 'audit',
        createdAt: old,
        categories: ['audit'],
        subjectIds: ['pw2'],
      },
      {
        path: at('describes'),
        category: 'audit',
        createdAt: old,
        categories: ['ratings'],
        subjectIds: ['pw2'],
      },
      {
        path: at('held'),
        category: 'audit',
        createdAt: old,
        categories: ['audit'],
        subjectIds: ['pw1'],
      },
    ];
    const ids = (paths: string[]) => paths.map((p) => p.split('/').pop());
    const holds = [{ holdId: 'h1', subjectId: 'pw1' }];
    // 365 days old: the audit period (30) alone would purge `describes`; the ratings period (400) keeps it.
    expect(ids(planPurge(policy, now, items, holds))).toEqual(['plain']);
    const shorter = { retentionDays: { audit: 30, ratings: 300 } };
    expect(ids(planPurge(shorter, now, items, holds))).toEqual(['plain', 'describes']);
    expect(ids(planPurge(shorter, now, items, []))).toEqual(['plain', 'describes', 'held']);
  });
});

describe('categories and recipient kinds end to end', () => {
  it('[R-PRV-028] a change entry must declare a category, a denial declares audit, and an undeclared entry is kept', async () => {
    const h = makeHarness();
    const undeclared = entryOf({ categories: undefined });
    expect(await codeOf(record(h.tx, 'orgA', undeclared as never, h.deps))).toBe('INVALID_INPUT');
    await list(worker, { unitId: 'u1' }, h.deps);
    h.tx.commit();
    const [denial] = [...h.tx.docs.entries()] as [string, { categories: string[] }][];
    expect(denial?.[1].categories).toEqual(['audit']);
    const old = '2020-01-01T00:00:00.000Z';
    const candidate = { path: 'orgs/orgA/audit/x', category: 'audit', createdAt: old };
    const policy = { retentionDays: { audit: 30 } };
    expect(planPurge(policy, new Date(T0), [candidate], [])).toEqual([]);
    expect(planPurge(policy, new Date(T0), [{ ...candidate, categories: ['audit'] }], [])).toEqual([
      'orgs/orgA/audit/x',
    ]);
  });
});

describe('categories and recipient kinds: kinds', () => {
  it('[R-PRV-027] only a school official or the person themselves is recorded; contractors are refused for now', async () => {
    const h = makeHarness();
    const target = 'orgs/orgA/units/u1/events/e1';
    const external = disclosureOf({ recipientKind: 'external', basis: 'consent' });
    expect(await codeOf(recordRead(h.tx, unitAdmin, target, external, h.deps))).toBe(
      'INVALID_INPUT',
    );
    const noGrant = disclosureOf({
      recipientKind: 'contractor',
      basis: 'contractor_school_official',
    });
    expect(await codeOf(recordRead(h.tx, unitAdmin, target, noGrant, h.deps))).toBe(
      'INVALID_INPUT',
    );
    const grant = { ...noGrant, supportGrantId: 'grant1' };
    expect(await codeOf(recordRead(h.tx, unitAdmin, target, grant, h.deps))).toBe(
      'NOT_SUPPORTED_YET',
    );
    const mine = disclosureOf({ recipient: 'someoneElse' });
    expect(await codeOf(recordRead(h.tx, unitAdmin, target, mine, h.deps))).toBe('INVALID_INPUT');
    expect(await codeOf(recordRead(h.tx, unitAdmin, target, disclosureOf(), h.deps))).toBe('OK');
    h.tx.commit();
    expect(h.tx.docs.size).toBe(1);
  });
});
