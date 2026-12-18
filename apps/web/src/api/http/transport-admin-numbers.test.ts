import { expect, it } from 'vitest';
import type { OverCapRow } from '../types';
import { fetchOf, json, make } from './test-kit';

type Any = (name: string, input: unknown) => Promise<unknown>;
const get = async (row: object) => {
  const t = make(fetchOf(() => json({ result: row })));
  return (await (t.call as unknown as Any)('overcap.get', {
    requestPath: 'orgs/o1/units/u1/overcapRequests/r1',
  })) as OverCapRow;
};
const base = {
  id: 'r1',
  personId: 'p1',
  weekKey: '2027-W02',
  requestedMinutes: 1500,
  reasonCode: 'exam_week',
  otherCampusJob: 'no',
  state: 'pending',
  expiresAt: '2027-01-12T00:00:00.000Z',
  version: 3,
  needsOtherCoordinator: false,
};
const numbers = {
  weekStart: '2027-01-11T08:00:00.000Z',
  allocatedMinutes: 900,
  proctoringMinutes: 420,
  limitMinutes: 1200,
  maxGradingMinutes: 780,
  approvable: true,
  totalAcrossUnits: 9999,
};

it("the HTTP adapter: [R-UX-090] the name, exam title and this department's numbers pass through, and nothing else", async () => {
  const row = await get({ ...base, displayName: 'ISA 4f2a', examTitle: 'Midterm', numbers });
  expect(row.displayName).toBe('ISA 4f2a');
  expect(row.examTitle).toBe('Midterm');
  expect(Object.keys(row.numbers ?? {}).sort()).toEqual(
    [
      'allocatedMinutes',
      'approvable',
      'limitMinutes',
      'maxGradingMinutes',
      'proctoringMinutes',
      'weekStart',
    ].sort(),
  );
});

it('the HTTP adapter: [R-UX-090] numbers that arrive incomplete are no numbers, never a partly blank sentence', async () => {
  const { limitMinutes: _l, ...partial } = numbers;
  void _l;
  expect((await get({ ...base, numbers: partial })).numbers).toBeUndefined();
});
