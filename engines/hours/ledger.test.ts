import { expect, it } from 'vitest';
import { parseLedger } from './ledger';
import { addWork } from './work';
import { PERSON, START, codeOf, ledgerAt, ledgerDoc, makeWorld, slotOf } from './testing.fakes';

const entry = (n: number, minutes = 60, unit = 'u1') => ({
  slotPath: slotOf(n, unit),
  unitId: unit,
  minutes,
});

const bad: [string, unknown][] = [
  ['not an object', 'x'],
  ['an array', []],
  ['null', null],
  ['a missing field', { allocatedByUnit: {}, workMinutes: 0, entries: [] }],
  ['an extra field', ledgerDoc({ legacyMinutes: 0 })],
  ['work minutes that are not the sum', ledgerDoc({ workMinutes: 30, entries: [entry(1)] })],
  [
    'an entry with an unknown exclusion',
    ledgerDoc({ workMinutes: 0, entries: [{ ...entry(1), excluded: 'sick' }] }),
  ],
  ['NaN work minutes', ledgerDoc({ workMinutes: Number.NaN })],
  ['negative work minutes', ledgerDoc({ workMinutes: -1 })],
  ['a fractional version', ledgerDoc({ version: 1.5 })],
  ['version 0', ledgerDoc({ version: 0 })],
  ['entries that are not a list', ledgerDoc({ entries: {} })],
  ['a duplicate slot', ledgerDoc({ workMinutes: 120, entries: [entry(1), entry(1)] })],
  [
    'an entry with a foreign unit',
    ledgerDoc({ workMinutes: 60, entries: [{ ...entry(1), unitId: 'u2' }] }),
  ],
  [
    'an entry in another organization',
    ledgerDoc({
      workMinutes: 60,
      entries: [{ ...entry(1), slotPath: 'orgs/orgB/units/u1/events/e1/slots/s1' }],
    }),
  ],
  [
    'an entry with an unparsable slot',
    ledgerDoc({ workMinutes: 60, entries: [{ ...entry(1), slotPath: 7 }] }),
  ],
  [
    'an entry with extra fields',
    ledgerDoc({ workMinutes: 60, entries: [{ ...entry(1), note: 'x' }] }),
  ],
  ['zero-minute entry', ledgerDoc({ entries: [entry(1, 0)] })],
  ['an over-long entry', ledgerDoc({ workMinutes: 10_081, entries: [entry(1, 10_081)] })],
  [
    'too many entries',
    ledgerDoc({
      workMinutes: 51,
      entries: Array.from({ length: 51 }, (_, i) => entry(i + 1, 1)),
    }),
  ],
  ['admin change times that are a list', ledgerDoc({ adminSetAt: [] })],
  ['admin change times that are null', ledgerDoc({ adminSetAt: null })],
  ['an admin change for a bad unit ID', ledgerDoc({ adminSetAt: { 'a/b': 5 } })],
  ['a negative admin change time', ledgerDoc({ adminSetAt: { u1: -1 } })],
  [
    'too many admin change times',
    ledgerDoc({
      adminSetAt: Object.fromEntries(Array.from({ length: 51 }, (_, i) => [`u${i}`, 1])),
    }),
  ],
  ['an over-limit flag that is false', ledgerDoc({ overSoftLimit: false })],
  [
    'an approval with a missing field',
    ledgerDoc({
      workMinutes: 60,
      entries: [{ ...entry(1), approval: { reducedByMinutes: 5, priorMinutes: 9 } }],
    }),
  ],
  [
    'an approval that reduces by nothing',
    ledgerDoc({
      workMinutes: 60,
      entries: [{ ...entry(1), approval: { reducedByMinutes: 0, priorMinutes: 9, approvedAt: 1 } }],
    }),
  ],
  ['allocations that are a list', ledgerDoc({ allocatedByUnit: [] })],
  ['allocations that are null', ledgerDoc({ allocatedByUnit: null })],
  ['a negative allocation', ledgerDoc({ allocatedByUnit: { u1: -1 } })],
  ['a fractional allocation', ledgerDoc({ allocatedByUnit: { u1: 1.5 } })],
  ['an allocation for a bad unit ID', ledgerDoc({ allocatedByUnit: { 'a/b': 5 } })],
  [
    'too many allocations',
    ledgerDoc({
      allocatedByUnit: Object.fromEntries(Array.from({ length: 51 }, (_, i) => [`u${i}`, 1])),
    }),
  ],
];
for (const [name, doc] of bad) {
  it(`rejects ${name}`, () => {
    expect(() => parseLedger(doc, 'orgA')).toThrow(
      /ledger|entr|slot|allocation|minutes|version|sum|unit|admin|flag|approval|reduction/i,
    );
    try {
      parseLedger(doc, 'orgA');
    } catch (e) {
      expect((e as { code: string }).code).toBe('LEDGER_INVALID');
    }
  });
}

it('accepts a valid ledger and returns a clean copy', () => {
  const doc = ledgerDoc({ allocatedByUnit: { u1: 600 }, workMinutes: 60, entries: [entry(1)] });
  expect(parseLedger(doc, 'orgA')).toEqual(doc);
});

it('accepts the optional admin change times, over-limit flag and approval record', () => {
  const doc = ledgerDoc({
    allocatedByUnit: { u1: 600 },
    workMinutes: 60,
    entries: [
      { ...entry(1), approval: { reducedByMinutes: 20, priorMinutes: 620, approvedAt: 5 } },
    ],
    adminSetAt: { u1: 7 },
    overSoftLimit: true,
  });
  expect(parseLedger(doc, 'orgA')).toEqual(doc);
});

it('addWork refuses to build on a ledger whose sum is wrong and leaves it untouched', async () => {
  const w = makeWorld();
  const corrupt = ledgerDoc({ workMinutes: 30, entries: [entry(1)] });
  w.store.seed(ledgerAt(), corrupt);
  const call = w.run((tx, deps) => addWork(tx, PERSON, slotOf(2), 'u1', START, 60, deps));
  expect(await codeOf(call)).toBe('LEDGER_INVALID');
  expect(w.store.at(ledgerAt())).toEqual(corrupt);
});
