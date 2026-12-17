import { describe, expect, it } from 'vitest';
import { canTransition, requireTransition, TRANSITIONS } from './lifecycle';
import { SLOT_STATES } from './types';
import type { SlotState } from './types';

const ALLOWED: [SlotState, SlotState][] = [
  ['closed', 'open'],
  ['closed', 'cancelled'],
  ['open', 'assigned'],
  ['open', 'cancelled'],
  ['assigned', 'open'],
  ['assigned', 'checked_in'],
  ['assigned', 'no_show'],
  ['assigned', 'cancelled'],
  ['checked_in', 'completed'],
  ['no_show', 'checked_in'],
];

describe('slot lifecycle table', () => {
  it('[R-EXM-025] allows exactly the ten moves of the seven-state diagram (nine plus no_show to checked_in, T2-011) and refuses every other pair', () => {
    expect(SLOT_STATES).toHaveLength(7);
    for (const from of SLOT_STATES) {
      for (const to of SLOT_STATES) {
        const expected = ALLOWED.some(([a, b]) => a === from && b === to);
        expect(canTransition(from, to), `${from} to ${to}`).toBe(expected);
      }
    }
    expect(Object.values(TRANSITIONS).flat()).toHaveLength(ALLOWED.length);
  });

  it('[R-EXM-025] has no way out of a finished slot, except back from no_show to checked_in', () => {
    for (const end of ['completed', 'cancelled'] as const) expect(TRANSITIONS[end]).toEqual([]);
    expect(TRANSITIONS.no_show).toEqual(['checked_in']);
  });

  it('[R-EXM-025] throws SLOT_STATE for a move outside the table and allows one inside it', () => {
    expect(() => requireTransition('open', 'closed')).toThrow(/cannot move/);
    expect(() => requireTransition('completed', 'open')).toThrowError(
      expect.objectContaining({ code: 'SLOT_STATE' }),
    );
    expect(() => requireTransition('open', 'assigned')).not.toThrow();
  });
});
