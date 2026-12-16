import { describe, expect, it } from 'vitest';
import { record } from './index';
import { allowAll, codeOf, disclosureOf, entryOf, makeHarness, recordSetup } from './testing.fakes';

class Odd {
  value = 1;
}
const e = entryOf;
const deep = { a: { b: { c: { d: { e: { f: { g: 1 } } } } } } };
const wide = Object.fromEntries(Array.from({ length: 501 }, (_, i) => [`k${i}`, i]));
const proto = JSON.parse('{"__proto__": {"a": 1}}') as object;

const badEntries: [string, unknown][] = [
  ['null entry', null],
  ['array entry', []],
  ['string entry', 'x'],
  ['unknown field', e({ extra: 1 })],
  ['missing actor', e({ actorId: undefined })],
  ['actor with a slash', e({ actorId: 'a/b' })],
  ['actor too long', e({ actorId: 'a'.repeat(65) })],
  ['empty action', e({ action: '' })],
  ['action with a space', e({ action: 'slot claimed' })],
  ['action starting with a capital', e({ action: 'Slot.claimed' })],
  ['action with a trailing dot', e({ action: 'slot.' })],
  ['action not a string', e({ action: 5 })],
  ['target not a string', e({ target: 5 })],
  ['target relative', e({ target: 'units/u1/events/e1' })],
  ['target in another organization', e({ target: 'orgs/orgB/units/u1' })],
  ['target not under orgs', e({ target: 'people/orgA/p1' })],
  ['target with dot-dot', e({ target: 'orgs/orgA/units/../orgs/orgB/x' })],
  ['target with a single dot', e({ target: 'orgs/orgA/./x' })],
  ['target with an empty segment', e({ target: 'orgs/orgA//x' })],
  ['target with a trailing slash', e({ target: 'orgs/orgA/units/u1/' })],
  ['target with a bad unit', e({ target: `orgs/orgA/units/${'u'.repeat(65)}/x` })],
  ['target too long', e({ target: `orgs/orgA/${'a/'.repeat(300)}x` })],
];

const badTimesAndReasons: [string, unknown][] = [
  ['a caller-supplied time', e({ at: '2026-01-05T10:00:00.000Z' })],
  ['empty reason', e({ reason: '' })],
  ['long reason', e({ reason: 'r'.repeat(501) })],
  ['reason not a string', e({ reason: 7 })],
  ['empty subject list', e({ subjectIds: [] })],
  ['too many subjects', e({ subjectIds: Array.from({ length: 11 }, (_, n) => `p${n}`) })],
  ['bad subject', e({ subjectIds: ['a/b'] })],
  ['categories not a list', e({ categories: 'ratings' })],
  ['read without a disclosure', e({ action: 'read' })],
  ['disclosure on a change entry', e({ disclosure: disclosureOf() })],
  ['read with a reason', e({ action: 'read', disclosure: disclosureOf(), reason: 'x' })],
  ['read with a before', e({ action: 'read', disclosure: disclosureOf(), before: {} })],
  [
    'read with subjects outside the disclosure',
    e({ action: 'read', disclosure: disclosureOf(), subjectIds: ['p1'] }),
  ],
];

const badValues: [string, unknown][] = [
  ['before null', e({ before: null })],
  ['after an array', e({ after: [] })],
  ['after a string', e({ after: 'x' })],
  ['undefined value', e({ after: { a: undefined } })],
  ['NaN value', e({ after: { a: NaN } })],
  ['infinite value', e({ after: { a: Infinity } })],
  ['Date value', e({ after: { a: new Date() } })],
  ['function value', e({ after: { a: () => 1 } })],
  ['class instance', e({ after: { a: new Odd() } })],
  ['long string value', e({ after: { a: 'x'.repeat(1001) } })],
  ['too deep', e({ after: deep })],
  ['too many fields', e({ after: wide })],
  ['proto key', e({ after: proto })],
];

describe('record: fail-closed input checks', () => {
  it.each([...badEntries, ...badTimesAndReasons, ...badValues])(
    'rejects %s with INVALID_INPUT and writes nothing',
    async (_name, bad) => {
      const { run, h } = recordSetup();
      expect(await codeOf(run(bad))).toBe('INVALID_INPUT');
      h.tx.commit();
      expect(h.tx.docs.size).toBe(0);
    },
  );

  it('accepts null-prototype objects and null, boolean and number values', async () => {
    const { run } = recordSetup();
    const after = Object.assign(Object.create(null) as object, { a: null, b: true, c: 1.5 });
    expect(await codeOf(run(e({ after: { ...after, d: [1, 'x'] } })))).toBe('OK');
    expect(await codeOf(run(e({ after })))).toBe('OK');
  });
});

describe('record: bad dependencies', () => {
  it('rejects a bad organization, a missing allow-list or ID generator, and a bad generated ID', async () => {
    const h = makeHarness();
    const deps = { newId: h.deps.newId, now: h.deps.now, allowField: allowAll };
    const go = (org: unknown, d: object) => record(h.tx, org as string, e(), d as typeof deps);
    expect(await codeOf(go('a/b', deps))).toBe('INVALID_INPUT');
    expect(await codeOf(go('orgA', { newId: h.deps.newId }))).toBe('INVALID_INPUT');
    expect(await codeOf(go('orgA', { allowField: allowAll }))).toBe('INVALID_INPUT');
    const noId = { now: h.deps.now, allowField: allowAll };
    expect(await codeOf(go('orgA', noId))).toBe('INVALID_INPUT');
    expect(await codeOf(go('orgA', { ...deps, newId: () => 'bad/id' }))).toBe('INVALID_INPUT');
    expect(await codeOf(go('orgA', { ...deps, newId: () => 5 }))).toBe('INVALID_INPUT');
    expect(await codeOf(record(h.tx, 'orgA', e(), deps, 'a/b'))).toBe('INVALID_INPUT');
  });
});

describe('record: every change entry declares a category', () => {
  it.each([
    ['no categories field', undefined],
    ['an empty list', []],
    ['eleven categories', Array.from({ length: 11 }, (_, n) => `c${n}`)],
    ['a bad category', ['a/b']],
    ['a string', 'slots'],
  ])('[R-PRV-028] refuses a change entry with %s', async (_name, categories) => {
    const { run, h } = recordSetup();
    expect(await codeOf(run(e({ categories })))).toBe('INVALID_INPUT');
    h.tx.commit();
    expect(h.tx.docs.size).toBe(0);
  });

  it('[R-PRV-028] stores the declared categories and drops repeats', async () => {
    const { run, h } = recordSetup();
    await run(e({ categories: ['slots', 'hours', 'slots'] }));
    h.tx.commit();
    expect(h.tx.at('orgs/orgA/audit/id001')?.categories).toEqual(['slots', 'hours']);
  });
});
