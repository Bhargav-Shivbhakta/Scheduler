import { describe, expect, it } from 'vitest';
import { recordRead } from './index';
import { T0, codeOf, disclosureOf, makeHarness, unitAdmin } from './testing.fakes';

const target = 'orgs/orgA/units/u1/events/e1/private/assignment';

describe('recordRead', () => {
  it('[R-PRV-025] writes a structured disclosure record, flat on the entry', async () => {
    const h = makeHarness();
    const d = disclosureOf({ subjectIds: ['pw1', 'pw2', 'pw1'], categories: ['ratings', 'hours'] });
    const id = await recordRead(h.tx, unitAdmin, target, d, h.deps);
    h.tx.commit();
    expect(h.tx.at(`orgs/orgA/audit/${id}`)).toEqual({
      actorId: 'pu1',
      action: 'read',
      target,
      unitId: 'u1',
      at: T0,
      subjectIds: ['pw1', 'pw2'],
      recipient: 'pu1',
      recipientKind: 'school_official',
      basis: 'legitimate_educational_interest',
      purpose: 'review',
      categories: ['ratings', 'hours'],
    });
  });

  it('[R-SEC-047] takes the time from the server clock, never from the caller', async () => {
    const h = makeHarness();
    const later = new Date('2027-03-04T05:06:07.000Z');
    await recordRead(h.tx, unitAdmin, target, disclosureOf(), { ...h.deps, now: () => later });
    h.tx.commit();
    expect(h.tx.at('orgs/orgA/audit/id001')?.at).toBe('2027-03-04T05:06:07.000Z');
  });

  it('refuses a target outside the caller organization and records nothing', async () => {
    const h = makeHarness();
    const other = 'orgs/orgB/units/u1/events/e1';
    const run = recordRead(h.tx, unitAdmin, other, disclosureOf(), h.deps);
    expect(await codeOf(run)).toBe('INVALID_INPUT');
    h.tx.commit();
    expect(h.tx.docs.size).toBe(0);
  });
});

describe('recordRead: the recipient is the reader', () => {
  it.each([
    ['school_official', {}],
    ['self', { recipientKind: 'self', basis: 'own_record', recipient: 'pw1', subjectIds: ['pw1'] }],
  ])('[R-PRV-025] refuses a %s recipient who is not the person reading', async (_kind, extra) => {
    const h = makeHarness();
    const other = { ...unitAdmin, pid: 'someoneElse' };
    const d = disclosureOf(extra);
    expect(await codeOf(recordRead(h.tx, other, target, d, h.deps))).toBe('INVALID_INPUT');
    h.tx.commit();
    expect(h.tx.docs.size).toBe(0);
  });

  it('[R-PRV-025] accepts the reader as recipient and logs them as the actor', async () => {
    const h = makeHarness();
    await recordRead(h.tx, unitAdmin, target, disclosureOf(), h.deps);
    h.tx.commit();
    expect(h.tx.at('orgs/orgA/audit/id001')).toMatchObject({ actorId: 'pu1', recipient: 'pu1' });
  });
});

describe('recordRead: fixed values only', () => {
  const cases: [string, Record<string, unknown>][] = [
    ['no subjects', { subjectIds: [] }],
    ['subjects not a list', { subjectIds: 'pw1' }],
    ['a bad subject', { subjectIds: ['a/b'] }],
    ['too many subjects', { subjectIds: Array.from({ length: 1001 }, (_, n) => `p${n}`) }],
    ['a bad recipient', { recipient: 'a b' }],
    ['no recipient', { recipient: undefined }],
    ['a recipient kind outside the enum', { recipientKind: 'partner' }],
    ['a basis in free text', { basis: 'because I said so' }],
    ['a purpose in free text', { purpose: 'looking around' }],
    ['a purpose that is not a string', { purpose: 5 }],
    ['no categories', { categories: [] }],
    ['too many categories', { categories: Array.from({ length: 1001 }, (_, n) => `c${n}`) }],
    ['a field that is not accepted', { reason: 'x' }],
  ];

  it.each(cases)('rejects %s', async (_name, extra) => {
    const h = makeHarness();
    const run = recordRead(h.tx, unitAdmin, target, disclosureOf(extra), h.deps);
    expect(await codeOf(run)).toBe('INVALID_INPUT');
    h.tx.commit();
    expect(h.tx.docs.size).toBe(0);
  });

  it.each([null, 'x', []])('rejects a disclosure that is %j', async (bad) => {
    const h = makeHarness();
    const run = recordRead(h.tx, unitAdmin, target, bad as never, h.deps);
    expect(await codeOf(run)).toBe('INVALID_INPUT');
  });
});

describe('recordRead: bad caller or clock', () => {
  it.each([
    ['no caller', null, {}],
    ['bad caller organization', { ...unitAdmin, orgId: 'a/b' }, {}],
    ['bad caller person', { ...unitAdmin, pid: '' }, {}],
    ['no clock', unitAdmin, { now: undefined }],
    ['clock not a date', unitAdmin, { now: () => 'now' }],
    ['clock invalid', unitAdmin, { now: () => new Date('nope') }],
  ])('rejects %s', async (_name, ctx, over) => {
    const h = makeHarness();
    const deps = { ...h.deps, ...over } as typeof h.deps;
    const run = recordRead(h.tx, ctx as never, target, disclosureOf(), deps);
    expect(await codeOf(run)).toBe('INVALID_INPUT');
  });
});
