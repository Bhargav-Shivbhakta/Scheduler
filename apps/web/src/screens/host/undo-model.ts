export const UNDO_MS = 10_000;

/** What is left of the 10-second Undo bar, by server time (P-54). */
export const undoLeftMs = (confirmedAtMs: number, now: number): number =>
  Math.max(0, confirmedAtMs + UNDO_MS - now);

export const undoSeconds = (confirmedAtMs: number, now: number): number =>
  Math.ceil(undoLeftMs(confirmedAtMs, now) / 1000);
