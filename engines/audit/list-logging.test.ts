import { describe, expect, it } from 'vitest';
import { list, unwrapList } from './index';
import { T0, codeOf, makeHarness, orgAdmin, rec, unitAdmin } from './testing.fakes';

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
      recipient: 'padmin',
      recipientKind: 'school_official',
      basis: 'legitimate_educational_interest',
      purpose: 'list',
      at: T0,
    });
    expect(h.tx.at('orgs/orgA/audit/id002')).toMatchObject({
      actorId: 'pu1',
      target: 'orgs/orgA/units/u1/audit',
      unitId: 'u1',
    });
  });

  it('[R-PRV-025] records the subject IDs and categories of the entries it returned', async () => {
    const h = makeHarness([
      rec('a1', { subjectIds: ['pw1', 'pw2'], categories: ['hours'] }),
      rec('a2', { subjectIds: ['pw2', 'pw3'], categories: ['ratings', 'hours'] }),
      rec('a3', { at: '2025-01-01T00:00:00.000Z' }),
    ]);
    await list(orgAdmin, { pageSize: 2 }, h.deps);
    h.tx.commit();
    const logged = h.tx.at('orgs/orgA/audit/id001');
    expect([...(logged?.subjectIds as string[])].sort()).toEqual(['pw1', 'pw2', 'pw3']);
    expect([...(logged?.categories as string[])].sort()).toEqual(['hours', 'ratings']);
  });
});

describe('list: empty pages and read log failures', () => {
  it('[R-PRV-025] names the audit category when the entries describe nothing, and no subjects for none', async () => {
    const h = makeHarness([rec('a1')]);
    await list(orgAdmin, {}, h.deps);
    await list(orgAdmin, { actorId: 'nobody' }, h.deps);
    h.tx.commit();
    expect(h.tx.at('orgs/orgA/audit/id001')).toMatchObject({
      subjectIds: [],
      categories: ['audit'],
    });
    expect(h.tx.at('orgs/orgA/audit/id002')).toMatchObject({
      subjectIds: [],
      categories: ['audit'],
    });
  });

  it('returns no entries when the read log cannot be written', async () => {
    const h = makeHarness([rec('a1')]);
    const deps = { ...h.deps, newId: () => 'bad/id' };
    expect(await codeOf(list(orgAdmin, {}, deps))).toBe('INVALID_INPUT');
    h.tx.commit();
    expect(h.tx.docs.size).toBe(0);
  });

  it('returns no entries when the reader gives a subject that is not an ID', async () => {
    const h = makeHarness([rec('a1', { subjectIds: ['a/b'] })]);
    expect(await codeOf(list(orgAdmin, {}, h.deps))).toBe('INVALID_INPUT');
  });

  it('unwrapList returns the page of a successful call', async () => {
    const h = makeHarness([rec('a1')]);
    expect(unwrapList(await list(orgAdmin, {}, h.deps)).items).toHaveLength(1);
  });
});
