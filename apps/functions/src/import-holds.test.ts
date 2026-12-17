import { expect, it } from 'vitest';
import { HOLD_PAGE, legalHolds, MAX_HOLDS } from './import-holds';
import type { HoldDoc, HoldsSource } from './import-holds';

const doc = (i: number, data: Record<string, unknown> = {}): HoldDoc => ({
  id: `h${String(i).padStart(6, '0')}`,
  data,
});
const source = (all: readonly HoldDoc[], calls: (string | null)[] = []): HoldsSource => ({
  page: (_o, after, limit) => {
    calls.push(after);
    const rest = after === null ? all : all.filter((d) => d.id > after);
    return Promise.resolve(rest.slice(0, limit));
  },
});

it('[R-IMP-019] no holds means none', async () => {
  expect(await legalHolds(source([]))('o1', 'u1')).toEqual([]);
});
it('[R-IMP-019] org, unit and subject holds apply to the unit; another unit\u2019s hold does not', async () => {
  const holds = await legalHolds(
    source([
      doc(1, { category: 'imports' }),
      doc(2, { unitId: 'u1', category: 'hours' }),
      doc(3, { unitId: 'u2', category: 'imports' }),
      doc(4, { subjectId: 'p1' }),
      doc(5, { unitId: 7, category: 5 }),
    ]),
  )('o1', 'u1');
  expect(holds).toEqual([{ category: 'imports' }, { category: 'hours' }, { subjectId: 'p1' }, {}]);
});
it('[R-IMP-019] pages through every hold, never stopping at the first page', async () => {
  const all = Array.from({ length: HOLD_PAGE * 2 + 5 }, (_, i) => doc(i, { category: 'c' }));
  const calls: (string | null)[] = [];
  const holds = await legalHolds(source(all, calls))('o1', 'u1');
  expect(holds).toHaveLength(all.length);
  expect(calls).toHaveLength(3);
  expect(calls[0]).toBeNull();
});
it('[R-IMP-019] a full last page is followed by one more read', async () => {
  const all = Array.from({ length: HOLD_PAGE }, (_, i) => doc(i));
  const calls: (string | null)[] = [];
  expect(await legalHolds(source(all, calls))('o1', 'u1')).toHaveLength(HOLD_PAGE);
  expect(calls).toHaveLength(2);
});
it('[R-IMP-019] more holds than the limit is an error, never a silent cut-off', async () => {
  const all = Array.from({ length: MAX_HOLDS + 1 }, (_, i) => doc(i));
  await expect(legalHolds(source(all))('o1', 'u1')).rejects.toThrow('TOO_MANY_HOLDS');
});
it('[R-IMP-019] a read that fails fails the whole call', async () => {
  const failing: HoldsSource = { page: () => Promise.reject(new Error('STORE_DOWN')) };
  await expect(legalHolds(failing)('o1', 'u1')).rejects.toThrow('STORE_DOWN');
});
