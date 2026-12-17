import { expect, it } from 'vitest';
import type { Firestore } from 'firebase-admin/firestore';
import { createHoldPort } from './notifications-holds';

const dbOf = (docs: readonly Record<string, unknown>[]) =>
  ({
    collection: () => ({
      limit: () => ({
        get: () =>
          Promise.resolve({ size: docs.length, docs: docs.map((d) => ({ data: () => d })) }),
      }),
    }),
  }) as unknown as Firestore;

it('[R-NOT-028] reads the holds of an organization; a hold that is not understood holds everything', async () => {
  const port = createHoldPort(
    dbOf([{ category: 'notifications' }, { subjectId: 'p1' }, { category: 7 }, {}]),
  );
  expect(await port.holdsOf('o1')).toEqual([
    { category: 'notifications' },
    { subjectId: 'p1' },
    {},
    {},
  ]);
});

it('[R-NOT-028] refuses to read more holds than the limit, so the sweep skips that organization', async () => {
  const many = Array.from({ length: 201 }, () => ({ category: 'x' }));
  await expect(createHoldPort(dbOf(many)).holdsOf('o1')).rejects.toThrow();
});
