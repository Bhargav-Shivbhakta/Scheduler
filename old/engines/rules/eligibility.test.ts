import { describe, expect, it } from 'vitest';
import { checkEligibility } from './eligibility';
import { baseInput, emptyBooking, NOW, reason, slotWith, START } from './testing.fixtures';

describe('claim state checks', () => {
  it('accepts a clean claim', () => {
    expect(checkEligibility(baseInput())).toEqual({ ok: true, needsOverCapRequest: false });
  });
  it('[R-CLM-012, R-EXM-021] refuses unless the event is locked', () => {
    const ev = baseInput().event;
    expect(reason(baseInput({ event: { ...ev, status: 'scheduled' } }))).toBe('EVENT_NOT_LOCKED');
    expect(reason(baseInput({ event: { ...ev, status: 'cancelled' } }))).toBe('EVENT_NOT_LOCKED');
  });
  it('[R-CLM-012] refuses once the event has started, exactly at start included', () => {
    expect(reason(baseInput({ now: START }))).toBe('EVENT_STARTED');
    expect(reason(baseInput({ now: START + 1 }))).toBe('EVENT_STARTED');
    expect(reason(baseInput({ now: START - 1 }))).toBe('OK');
  });
  it('[R-EXM-016] refuses while an admin change is in progress', () => {
    const ev = baseInput().event;
    expect(reason(baseInput({ event: { ...ev, status: 'changing' } }))).toBe('EVENT_CHANGING');
  });
  it('[R-CLM-012] refuses a slot that is not open', () => {
    for (const state of ['closed', 'assigned', 'completed', 'no_show', 'cancelled'] as const) {
      expect(reason(baseInput({ slot: slotWith({ state }) }))).toBe('SLOT_NOT_OPEN');
    }
  });
  it('[R-CLM-012] an expired hold counts as open; a live hold by someone else does not', () => {
    const held = (holdUntil: number | null, holdBy = 'w2') =>
      baseInput({ slot: slotWith({ holdBy, holdUntil }) });
    expect(reason(held(NOW + 1))).toBe('HOLD_BY_OTHER');
    expect(reason(held(NOW))).toBe('OK');
    expect(reason(held(NOW - 1))).toBe('OK');
    expect(reason(held(null))).toBe('HOLD_BY_OTHER');
    expect(reason(held(NOW + 1, 'w1'))).toBe('OK');
    expect(reason(held(null, 'w1'))).toBe('OK');
  });
});

describe('claim state checks (2)', () => {
  it('[R-CLM-002] refuses someone who is not an active member', () => {
    expect(reason(baseInput({ isActiveMember: false }))).toBe('NOT_MEMBER');
  });
  it('[R-CLM-005] refuses a worker enrolled in the event offering', () => {
    const booking = { ...emptyBooking, enrolledOfferingIds: ['x', 'off1'] };
    expect(reason(baseInput({ booking }))).toBe('ENROLLED_IN_OFFERING');
    expect(reason(baseInput({ booking: { ...emptyBooking, enrolledOfferingIds: ['x'] } }))).toBe(
      'OK',
    );
  });
});
