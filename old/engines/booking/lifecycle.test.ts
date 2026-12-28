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
  ['assigned', 'unconfirmed'],
  ['assigned', 'cancelled'],
  ['checked_in', 'completed'],
  ['checked_in', 'assigned'],
  ['checked_in', 'no_show'],
  ['checked_in', 'unconfirmed'],
  ['no_show', 'checked_in'],
  ['no_show', 'unconfirmed'],
  ['unconfirmed', 'checked_in'],
  ['unconfirmed', 'no_show'],
];

describe('slot lifecycle table', () => {
  it('[R-EXM-041] allows exactly the seventeen moves of the eight-state diagram (the ten of T2-011 plus those of `unconfirmed` and the undo, P-54, P-57, P-59) and refuses every other pair', () => {
    expect(SLOT_STATES).toHaveLength(8);
    for (const from of SLOT_STATES) {
      for (const to of SLOT_STATES) {
        const expected = ALLOWED.some(([a, b]) => a === from && b === to);
        expect(canTransition(from, to), `${from} to ${to}`).toBe(expected);
      }
    }
    expect(Object.values(TRANSITIONS).flat()).toHaveLength(ALLOWED.length);
  });

  it('[R-EXM-041] has no way out of a finished slot, and an unconfirmed slot can never be dropped, changed or cancelled', () => {
    for (const end of ['completed', 'cancelled'] as const) expect(TRANSITIONS[end]).toEqual([]);
    expect(TRANSITIONS.no_show).toEqual(['checked_in', 'unconfirmed']);
    for (const to of ['open', 'cancelled', 'assigned', 'completed'] as const)
      expect(() => requireTransition('unconfirmed', to), `unconfirmed to ${to}`).toThrowError(
        expect.objectContaining({ code: 'SLOT_STATE' }),
      );
  });

  it('[R-EXM-041] throws SLOT_STATE for a move outside the table and allows one inside it', () => {
    expect(() => requireTransition('open', 'closed')).toThrow(/cannot move/);
    expect(() => requireTransition('completed', 'open')).toThrowError(
      expect.objectContaining({ code: 'SLOT_STATE' }),
    );
    expect(() => requireTransition('open', 'assigned')).not.toThrow();
  });
});
