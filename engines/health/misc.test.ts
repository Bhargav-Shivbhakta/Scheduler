import { expect, it } from 'vitest';
import * as api from './index';
import { HealthError, invalidInput, isHealthError, notAuthorized, recordInvalid } from './errors';
import { checkFinding, parseItem, parseMeta } from './item-doc';
import { parseRun } from './run-doc';
import { finding } from './testing.fakes';
import { itemCollection, itemId, targetHash } from './paths';
import { requireDate, requireId, requireInt, nowMs, parseOrgPath, asRecord } from './validate';
import { loadOrgFacts } from './claim';
import { setup } from './testing.fakes';

it('describes itself and lists the 21 checks with a mode and an audience', () => {
  expect(api.describeEngine().name).toBe('health');
  expect(api.CHECKS).toHaveLength(21);
  expect(api.CHECKS.map((c) => c.id)).toEqual(api.CHECK_IDS);
  expect(api.checkById('H-08')).toMatchObject({ mode: 'A', deletes: true });
  expect(api.checkById('H-99')).toBeUndefined();
  expect(api.CHECKS.filter((c) => c.deletes).map((c) => c.id)).toEqual(['H-07', 'H-08', 'H-21']);
  expect(api.ATTENTION_PAGE).toBe(50);
  expect(api.MAX_OPEN_PER_UNIT).toBe(500);
});

it('typed errors carry a code and a plain sentence', () => {
  for (const e of [invalidInput('x'), recordInvalid('thing'), notAuthorized()]) {
    expect(isHealthError(e)).toBe(true);
    expect(e).toBeInstanceOf(HealthError);
  }
  expect(isHealthError(new Error('x'))).toBe(false);
  expect(recordInvalid('thing').code).toBe('RECORD_INVALID');
});

it('paths are deterministic and never carry the target', () => {
  expect(itemId('H-13', 'orgs/o1/a')).toBe(itemId('H-13', 'orgs/o1/a'));
  expect(itemId('H-13', 'orgs/o1/a')).not.toContain('orgs');
  expect(targetHash('a')).toHaveLength(20);
  expect(itemCollection('o1', { audience: 'ops' })).toBe('orgs/o1/healthOps/items');
  expect(itemCollection('o1', { audience: 'coordinator' })).toBe('orgs/o1/healthOps/items');
});

it('reads status and kind from the org and the zone from its public profile', async () => {
  const t = setup('Europe/Paris', 'trial');
  await t.store.runtime.transact(async (s) => {
    expect(await loadOrgFacts(s.tx, 'o1')).toEqual({
      status: 'active',
      timeZone: 'Europe/Paris',
      kind: 'trial',
    });
  });
});

it('refuses an organization with no time zone or no status instead of guessing', async () => {
  const t = setup();
  t.store.docs.delete('orgs/o1/public/profile');
  await expect(t.store.runtime.transact((s) => loadOrgFacts(s.tx, 'o1'))).rejects.toThrow(
    'not valid',
  );
  t.store.put('orgs/o1/public/profile', { timezone: 'UTC' });
  t.store.put('orgs/o1', { kind: 'standard' });
  await expect(t.store.runtime.transact((s) => loadOrgFacts(s.tx, 'o1'))).rejects.toThrow(
    'not valid',
  );
});

it('rejects a finding that is not well formed', () => {
  const bad = (over: object) => () => checkFinding('o1', { ...finding(), ...over } as never);
  expect(bad({})).not.toThrow();
  expect(bad({ targetPath: '../x' })).toThrow();
  expect(bad({ targetPath: 'orgs/o1' })).toThrow();
  expect(bad({ checkId: 'H-99' })).toThrow('Unknown');
  expect(bad({ category: 'grades' })).toThrow('category');
  expect(bad({ audience: 'everyone' })).toThrow('audience');
  expect(bad({ unitPath: undefined })).toThrow();
  expect(bad({ unitPath: 'orgs/o2/units/u1' })).toThrow('not in this organization');
  expect(bad({ subjectIds: ['a b'] })).toThrow('people');
  expect(bad({ subjectIds: Array.from({ length: 11 }, (_, i) => `p${i}`) })).toThrow('people');
  expect(bad({ labels: { course: 'x'.repeat(81) } })).toThrow('labels');
  expect(bad({ labels: { 'bad key': 'x' } })).toThrow('labels');
});

it('rejects stored documents of the wrong shape', () => {
  expect(() => parseItem({ kind: 'H-13' })).toThrow('not valid');
  expect(() => parseItem(null)).toThrow('not valid');
  expect(() => parseRun({})).toThrow('not valid');
  expect(() => parseMeta({ count: -1 })).toThrow('not valid');
  expect(parseMeta(undefined)).toEqual({ count: 0, capped: false });
});

it('checks ids, integers, dates and the clock', () => {
  expect(requireId('a_b-1', 'x')).toBe('a_b-1');
  expect(() => requireId('__proto__', 'x')).toThrow();
  expect(() => requireInt(1.5, 'x', 0, 3)).toThrow();
  expect(() => requireInt(Number.NaN, 'x', 0, 3)).toThrow();
  expect(requireInt(2, 'x', 0, 3)).toBe(2);
  expect(requireDate('2027-02-28', 'd')).toBe('2027-02-28');
  expect(() => requireDate('2027-02-30', 'd')).toThrow();
  expect(() => requireDate(5, 'd')).toThrow();
  expect(() => nowMs(undefined)).toThrow('clock');
  expect(() => nowMs(() => new Date(Number.NaN))).toThrow('clock');
  expect(nowMs(() => new Date(5))).toBe(5);
  expect(parseOrgPath('orgs/o1')).toBe('o1');
  expect(() => parseOrgPath('orgs/o1/x')).toThrow();
  expect(asRecord([])).toBeUndefined();
});
