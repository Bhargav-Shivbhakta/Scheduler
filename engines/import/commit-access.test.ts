import { describe, expect, it } from 'vitest';
import { requireAccessEnd } from './commit-access';
import type { ImportScope } from './ports';

const scope = (doc: object | undefined) =>
  ({ tx: { get: () => Promise.resolve(doc) } }) as unknown as ImportScope;
const at = { orgId: 'o1', unitId: 'u1' };

describe('requireAccessEnd', () => {
  it('[R-ACC-031] refuses a roster commit while the term has no access end, with ACCESS_END_UNSET', async () => {
    for (const doc of [undefined, {}, { workerAccessEndsOn: 5 }])
      await expect(requireAccessEnd(scope(doc), at, 't1')).rejects.toMatchObject({
        code: 'ACCESS_END_UNSET',
      });
  });

  it('[R-ACC-031] lets the commit go on once the unit has set the end date', async () => {
    await expect(
      requireAccessEnd(scope({ workerAccessEndsOn: '2027-05-21' }), at, 't1'),
    ).resolves.toBeUndefined();
  });
});
