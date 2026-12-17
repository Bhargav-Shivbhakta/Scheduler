/**
 * The one builder of `slot.holdEnded`, the event Notifications keys on to re-offer a slot whose
 * over-20 hold ended and to tell no host (R-NOT-040, T-63). `reason` is a fixed end code: the void
 * cause, or the request's end state (withdrawn, declined, expired).
 */
// @rule R-HRS-029
export function holdEndedEvent(slotPath: string, reason: string) {
  return {
    type: 'slot.holdEnded' as const,
    payload: { path: slotPath, state: 'open' as const, reason },
  };
}
