import { beforeEach, describe, expect, it } from 'vitest';
import { addTemporary } from './access-temp';
import type { World } from './testing.fakes';
import { ADD, UNIT, accessWorld, admin, codeOf, TERM } from './access.testing.fakes';
import type { MembershipDoc } from './types';

let w: World;
const add = (input: unknown) => w.run((d) => addTemporary(admin, UNIT, input, TERM, d));

beforeEach(() => {
  w = accessWorld();
});

describe('addTemporary grading minutes (T2-018, L18-10)', () => {
  it('[R-API-040] a missing grading value is 0 and is stored as the membership default', async () => {
    const { gradingMinutesPerWeek: _g, ...noGrading } = ADD;
    void _g;
    const out = await add(noGrading);
    const m = await w.store.get<MembershipDoc>(out.value.membershipPath);
    expect(m?.defaultGradingMinutesPerWeek).toBe(0);
    expect(out.audit[0]).toMatchObject({ after: { gradingMinutesPerWeek: 0 } });
  });

  it('[R-API-040] the audit entry records the minutes; 1200 is allowed and 1201, -1, 0.5 and text are INVALID_INPUT', async () => {
    const ok = await add({ ...ADD, gradingMinutesPerWeek: 1200 });
    expect(ok.audit[0]).toMatchObject({ after: { gradingMinutesPerWeek: 1200 } });
    for (const [i, bad] of [1201, -1, 0.5, '60', null, Number.NaN].entries())
      expect(await codeOf(add({ ...ADD, email: `x${i}@a.test`, gradingMinutesPerWeek: bad }))).toBe(
        'INVALID_INPUT',
      );
  });
});
