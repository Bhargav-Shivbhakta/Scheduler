import { describe, expect, it } from 'vitest';
import { ago, cand, NOW, pathOf, plan, throwsInvalid } from './retention.fakes';

const holdPolicy = { retentionDays: { records: 30, ratings: 400 } };
const oldDate = ago(100);
const holdItems = [
  {
    path: pathOf('a1'),
    category: 'records',
    createdAt: oldDate,
    subjectIds: ['pw1'],
    categories: ['ratings'],
  },
  { path: pathOf('a2'), category: 'records', createdAt: oldDate, subjectIds: ['pw2'] },
  { path: pathOf('r1'), category: 'ratings', createdAt: ago(500), subjectIds: ['pw1'] },
];

describe('planPurge: legal holds and described categories', () => {
  it('[R-PRV-026] never selects a record under a hold by category or by subject', () => {
    expect(plan(holdPolicy, holdItems, NOW, [])).toEqual(['a2', 'r1']);
    expect(plan(holdPolicy, holdItems, NOW, [{ holdId: 'h1', category: 'ratings' }])).toEqual([
      'a2',
    ]);
    expect(plan(holdPolicy, holdItems, NOW, [{ holdId: 'h2', subjectId: 'pw2' }])).toEqual(['r1']);
    expect(plan(holdPolicy, holdItems, NOW, [{ holdId: 'h3', subjectId: 'pw1' }])).toEqual(['a2']);
    expect(plan(holdPolicy, holdItems, NOW, [{ holdId: 'h4', category: 'records' }])).toEqual([
      'r1',
    ]);
  });

  it('[R-PRV-026] a hold with a category and a subject holds only records matching both', () => {
    const hold = { holdId: 'h5', category: 'records', subjectId: 'pw2' };
    expect(plan(holdPolicy, holdItems, NOW, [hold])).toEqual(['r1']);
    const other = { holdId: 'h6', category: 'ratings', subjectId: 'pw2' };
    expect(plan(holdPolicy, holdItems, NOW, [other])).toEqual(['a2', 'r1']);
  });
});

describe('planPurge: subject holds and entries that name no subjects', () => {
  const policy = { retentionDays: { audit: 30, records: 30 } };
  const audit = (id: string, extra = {}) => ({
    ...cand(id, ago(100), 'audit'),
    categories: ['audit'],
    ...extra,
  });
  const hold = [{ holdId: 'h1', subjectId: 'pw1' }];

  it('[R-PRV-026] a subject hold also holds every audit entry that names no subjects', () => {
    const items = [
      audit('wide'),
      audit('named', { subjectIds: ['pw1'] }),
      audit('other', { subjectIds: ['pw2'] }),
    ];
    expect(plan(policy, items, NOW, [])).toEqual(['wide', 'named', 'other']);
    expect(plan(policy, items, NOW, hold)).toEqual(['other']);
  });

  it('[R-PRV-026] the rule covers audit entries only, not other records without subjects', () => {
    const items = [cand('plain', ago(100)), audit('wide')];
    expect(plan(policy, items, NOW, hold)).toEqual(['plain']);
  });

  it('[R-PRV-026] a hold on a category and a subject still needs both to match', () => {
    const both = [{ holdId: 'h2', category: 'records', subjectId: 'pw1' }];
    expect(plan(policy, [audit('wide')], NOW, both)).toEqual(['wide']);
    const audits = [{ holdId: 'h3', category: 'audit', subjectId: 'pw1' }];
    expect(plan(policy, [audit('wide')], NOW, audits)).toEqual([]);
  });
});

describe('planPurge: described categories', () => {
  it('[R-PRV-026] keeps an entry at least as long as the longest category it describes', () => {
    const entry = {
      path: pathOf('e'),
      category: 'records',
      createdAt: ago(100),
      categories: ['ratings'],
    };
    expect(plan(holdPolicy, [entry])).toEqual([]);
    expect(plan(holdPolicy, [{ ...entry, createdAt: ago(401) }])).toEqual(['e']);
    const longer = { retentionDays: { records: 500, ratings: 40 } };
    expect(plan(longer, [{ ...entry, createdAt: ago(450) }])).toEqual([]);
    expect(plan(longer, [{ ...entry, createdAt: ago(501) }])).toEqual(['e']);
  });

  it('[R-PRV-026] keeps an entry when a category it describes has no schedule', () => {
    const entry = {
      path: pathOf('e'),
      category: 'records',
      createdAt: ago(5000),
      categories: ['responses'],
    };
    expect(plan(holdPolicy, [entry])).toEqual([]);
  });
});

describe('planPurge: bad holds and records', () => {
  it.each([
    ['holds not a list', 'x'],
    ['a hold that is not an object', [null]],
    ['a hold without an ID', [{ category: 'records' }]],
    ['a hold with neither category nor subject', [{ holdId: 'h' }]],
    ['a hold with a bad category', [{ holdId: 'h', category: 'a/b' }]],
    ['a hold with a bad subject', [{ holdId: 'h', subjectId: 'a/b' }]],
  ])('rejects %s and selects nothing', (_name, holds) => {
    expect(throwsInvalid(() => plan(holdPolicy, holdItems, NOW, holds))).toBe('INVALID_INPUT');
  });

  it.each([
    ['categories not a list', { categories: 'ratings' }],
    ['a bad described category', { categories: ['a/b'] }],
    ['subjects not a list', { subjectIds: 'pw1' }],
    ['a bad subject', { subjectIds: [5] }],
  ])('rejects a record with %s', (_name, extra) => {
    const bad = [{ path: pathOf('x'), category: 'records', createdAt: oldDate, ...extra }];
    expect(throwsInvalid(() => plan(holdPolicy, bad))).toBe('INVALID_INPUT');
  });
});

describe('planPurge: audit entries that declare no category', () => {
  const policy = { retentionDays: { audit: 30, slots: 30 } };
  const audit = (id: string, extra = {}) => ({ ...cand(id, ago(100), 'audit'), ...extra });

  it('[R-PRV-028] keeps an audit entry that declares no categories, however old', () => {
    expect(plan(policy, [audit('a'), audit('b', { categories: [] })])).toEqual([]);
  });

  it('[R-PRV-028] selects an audit entry that declares its categories once they are old enough', () => {
    expect(plan(policy, [audit('a', { categories: ['slots'] })])).toEqual(['a']);
  });
});
