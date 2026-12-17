import { expect, it } from 'vitest';
import type { Firestore } from 'firebase-admin/firestore';
import { createHoldPort } from './notifications-holds';

interface Doc {
  readonly id: string;
  readonly data: Record<string, unknown>;
}
/** A fake of the Firestore calls the port makes: ordered by ID, paged with `limit` and `startAfter`. */
function dbOf(docs: readonly Doc[]) {
  const reads: number[] = [];
  const db = {
    collection: (path: string) => {
      expect(path).toBe('orgs/o1/legalHolds');
      const query = (after?: string, size = 0): object => ({
        orderBy: () => query(after, size),
        limit: (n: number) => query(after, n),
        startAfter: (id: string) => query(id, size),
        get: () => {
          const from = after === undefined ? 0 : docs.findIndex((d) => d.id === after) + 1;
          const page = docs.slice(from, from + size);
          reads.push(page.length);
          return Promise.resolve({ docs: page.map((d) => ({ id: d.id, data: () => d.data })) });
        },
      });
      return query();
    },
  };
  return { db: db as unknown as Firestore, reads };
}
const holds = (n: number): Doc[] =>
  Array.from({ length: n }, (_, i) => ({
    id: `h${String(i).padStart(5, '0')}`,
    data: { category: 'x' },
  }));

it("[R-NOT-042] reads the fields {category, subjectId, unitId} with Audit's parser and nothing else", async () => {
  const { db } = dbOf([
    { id: 'a', data: { category: 'notifications' } },
    { id: 'b', data: { subjectId: 'p1', extra: 'ignored' } },
    { id: 'c', data: { unitId: 'u1', category: 'attendance' } },
  ]);
  expect(await createHoldPort(db).holdsOf('o1')).toEqual([
    { category: 'notifications' },
    { subjectId: 'p1' },
    { category: 'attendance', unitId: 'u1' },
  ]);
});

it('[R-NOT-042] a hold that Audit does not accept fails the whole read, so the organization is skipped', async () => {
  for (const data of [
    {},
    { category: 7 },
    { category: '../x' },
    { unitId: 'u 1' },
    { holdId: 1 },
  ]) {
    const { db } = dbOf([
      { id: 'ok', data: { category: 'x' } },
      { id: 'bad', data },
    ]);
    await expect(createHoldPort(db).holdsOf('o1')).rejects.toThrow('legal hold');
  }
});

it('[R-NOT-042] reads in pages of 200 up to 5000 holds, and throws on one more', async () => {
  const exact = dbOf(holds(5000));
  expect(await createHoldPort(exact.db).holdsOf('o1')).toHaveLength(5000);
  expect(exact.reads.slice(0, 3)).toEqual([200, 200, 200]);
  expect(exact.reads).toHaveLength(26); // 25 full pages and the empty one that ends the read
  await expect(createHoldPort(dbOf(holds(5001)).db).holdsOf('o1')).rejects.toThrow('too many');
});
