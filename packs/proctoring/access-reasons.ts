/**
 * The proctoring words for the fixed access reason codes (Legal L14-5). The engines use general
 * words, so the pack's `more_exams` reaches Identity as `more_work`; every other code is the same.
 */
const ENGINE_REASON: Readonly<Record<string, string>> = { more_exams: 'more_work' };

/** The engine's code for a reason the app sent; anything unknown passes through to be refused there. */
// @rule R-ACC-033
export function engineReason(reason: unknown): unknown {
  return typeof reason === 'string' && Object.hasOwn(ENGINE_REASON, reason)
    ? ENGINE_REASON[reason]
    : reason;
}
