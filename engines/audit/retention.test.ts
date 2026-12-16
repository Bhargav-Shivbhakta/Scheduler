import { describe, expect, it } from 'vitest';
import { planPurge, type RetentionPolicy } from './index';

import { DAY, NOW, ago, cand, pathOf, plan, throwsInvalid } from './retention.fakes';

describe('planPurge: no default period', () => {
  it('[R-PRV-010] purges nothing when the organization has no schedule', () => {
    const old = [cand('a', ago(5000)), cand('b', ago(100_000))];
    expect(plan({}, old)).toEqual([]);
    expect(plan({ retentionDays: undefined }, old)).toEqual([]);
    expect(plan({ retentionDays: {} }, old)).toEqual([]);
  });

  it('[R-PRV-010] purges nothing for a category the schedule does not name', () => {
    const policy = { retentionDays: { responses: 30 } };
    expect(plan(policy, [cand('a', ago(5000), 'records')])).toEqual([]);
  });

  it('[R-PRV-010] uses only the days the organization set, with no built-in period', () => {
    const items = [cand('a', ago(400)), cand('b', ago(200))];
    expect(plan({ retentionDays: { records: 365 } }, items)).toEqual(['a']);
    expect(plan({ retentionDays: { records: 100 } }, items)).toEqual(['a', 'b']);
    expect(plan({ retentionDays: { records: 1000 } }, items)).toEqual([]);
  });
});

describe('planPurge: never earlier than the schedule', () => {
  const policy = { retentionDays: { records: 30, responses: 90 } };

  it('[R-PRV-018] selects only records strictly older than their category schedule', () => {
    const items = [
      cand('old', ago(31)),
      cand('justOver', ago(30, 1)),
      cand('exact', ago(30)),
      cand('justUnder', ago(30, -1)),
      cand('young', ago(1)),
      cand('now', ago(0)),
      cand('future', new Date(NOW.getTime() + DAY).toISOString()),
    ];
    expect(plan(policy, items)).toEqual(['old', 'justOver']);
  });

  it('[R-PRV-018] applies each category its own schedule', () => {
    const items = [cand('a', ago(60), 'records'), cand('r', ago(60), 'responses')];
    expect(plan(policy, items)).toEqual(['a']);
  });

  it('keeps the input order of the records it selects', () => {
    const items = [cand('b', ago(60)), cand('a', ago(70)), cand('c', ago(1))];
    expect(plan(policy, items)).toEqual(['b', 'a']);
  });

  it('returns full paths, not bare IDs', () => {
    const out = planPurge(policy as RetentionPolicy, NOW, [cand('b', ago(60))], []);
    expect(out).toEqual(['orgs/o1/records/b']);
  });

  it('refuses two candidates with the same path and selects nothing', () => {
    const items = [cand('b', ago(60)), cand('b', ago(70))];
    expect(throwsInvalid(() => plan(policy, items))).toBe('INVALID_INPUT');
  });

  it('[R-PRV-018] plans nothing for no records and does not change its input', () => {
    const items = Object.freeze([cand('a', ago(60))]);
    expect(plan(policy, [])).toEqual([]);
    expect(plan(policy, items)).toEqual(['a']);
    expect(items).toEqual([cand('a', ago(60))]);
  });
});

describe('planPurge: fail closed on the policy', () => {
  it.each([
    ['null policy', null],
    ['string policy', 'x'],
    ['schedule an array', { retentionDays: [] }],
    ['schedule null', { retentionDays: null }],
    ['schedule a number', { retentionDays: 30 }],
    ['zero days', { retentionDays: { records: 0 } }],
    ['negative days', { retentionDays: { records: -5 } }],
    ['fractional days', { retentionDays: { records: 1.5 } }],
    ['text days', { retentionDays: { records: '30' } }],
    ['infinite days', { retentionDays: { records: Infinity } }],
    ['too many days', { retentionDays: { records: 36_501 } }],
    ['bad category', { retentionDays: { 'a/b': 30 } }],
  ])('rejects %s even with nothing to purge', (_name, policy) => {
    expect(throwsInvalid(() => plan(policy, []))).toBe('INVALID_INPUT');
  });
});

describe('planPurge: fail closed on records', () => {
  const ok = { retentionDays: { records: 30 } };

  it.each([
    ['not a list', 'x'],
    ['null record', [null]],
    ['record without a path', [{ category: 'records', createdAt: ago(60) }]],
    [
      'record with a bare ID instead of a path',
      [{ path: 'a', category: 'records', createdAt: ago(60) }],
    ],
    [
      'record with a path outside orgs',
      [{ path: 'x/y/z', category: 'records', createdAt: ago(60) }],
    ],
    [
      'record with a dot-dot path',
      [{ path: 'orgs/o1/../z', category: 'records', createdAt: ago(60) }],
    ],
    ['record without category', [{ path: pathOf('a'), createdAt: ago(60) }]],
    ['record with bad category', [cand('a', ago(60), 'x/y')]],
    ['record with bad time', [cand('a', '2026-01-01')]],
    ['record with impossible time', [cand('a', '2026-02-30T00:00:00.000Z')]],
  ])('rejects records that are %s and selects nothing', (_name, items) => {
    expect(throwsInvalid(() => plan(ok, items))).toBe('INVALID_INPUT');
  });

  it('rejects an invalid clock and too many records', () => {
    expect(throwsInvalid(() => plan(ok, [], 'now'))).toBe('INVALID_INPUT');
    expect(throwsInvalid(() => plan(ok, [], new Date('nope')))).toBe('INVALID_INPUT');
    const huge = { length: 100_001 };
    expect(throwsInvalid(() => plan(ok, Object.assign([], huge)))).toBe('INVALID_INPUT');
  });
});
