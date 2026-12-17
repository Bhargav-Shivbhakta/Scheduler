import type { RequestOutcome } from '../api/types';

/**
 * The earlier requests worth a notice. An approval without its maximum is not shown, so the text
 * never says "Do not grade more than 0 h" (Legal R2-5).
 */
export const shownOutcomes = (items: readonly RequestOutcome[]): readonly RequestOutcome[] =>
  items.filter((o) => o.kind !== 'approved' || o.maxMinutes !== undefined);
