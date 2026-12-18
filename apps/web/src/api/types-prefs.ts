export const PREF_TYPES = {
  optional: ['slotsOpen', 'examReminder', 'weeklySummary'],
  required: [
    'examChanged',
    'shiftReleased',
    'overCapDecision',
    'allocationChange',
    'checkinRecords',
    'accessChange',
    'urgentStaffing',
    'slotReopened', // required for a worker, never a switch (LR12-2)
  ],
} as const;
export type PrefType = (typeof PREF_TYPES.optional)[number];
export interface Prefs {
  readonly muted: readonly PrefType[];
  readonly calendarFeedActive: boolean;
  /** A trial host or coordinator whose role is withheld until a phone code is set up (R-SEC-068). */
  readonly needsSecondFactor?: true;
  readonly unlocks?: readonly string[];
}
