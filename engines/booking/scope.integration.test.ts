import { describe, expect, it } from 'vitest';
import { applyEventChange } from './change';
import { claimSlot } from './claim';
import { holdSlot } from './hold';
import { releaseAllForPerson } from './remove-person';
import { releaseSlot } from './release';
import { codeOf, ctxOf, makeWorld, slotPath } from './testing.fakes';

describe('scope refusals across every operation', () => {
  it('[R-CLM-033] a hold, a drop and an event change refuse paths of another organization or unit', async () => {
    const w = makeWorld(['w1'], 1);
    const other = ctxOf('w1', 'worker', 'o2');
    expect(await codeOf(holdSlot(other, slotPath(1), w.runtime))).toBe('NOT_AUTHORIZED');
    expect(await codeOf(releaseSlot(other, slotPath(1), w.runtime))).toBe('NOT_AUTHORIZED');
    const elsewhere = slotPath(1).replace('units/u1', 'units/u2');
    expect(await codeOf(claimSlot(ctxOf('w1'), elsewhere, w.runtime))).toBe('NOT_AUTHORIZED');
    expect(
      await codeOf(
        applyEventChange('orgs/o2/units/u1/events/e1', 3, { ...w.runtime, domainEventId: 'd1' }),
      ),
    ).not.toBe('OK');
    expect(
      await codeOf(releaseAllForPerson('orgs/o1/people/w1', 'orgs/o2/units/u1', w.runtime)),
    ).toBe('INVALID_INPUT');
    expect(w.store.commits).toHaveLength(0);
  });
});
