import type {
  ConfirmRow,
  HostSlotRow,
  MarkRecord,
  NotRunAnswer,
  NotRunOutcome,
} from './types-host';

/**
 * The screen's rows for a Mark present, built from the server's bare array. The server answers one
 * row per person, in the order of the distinct people sent, so `personId` comes from the input.
 * `byCode` is a check-in the ISA made with their own code; `confirmedAt` is the row's `at`.
 */
export function markRecordsOf(
  personIds: readonly string[],
  rows: readonly ConfirmRow[],
): readonly MarkRecord[] {
  const people = [...new Set(personIds)];
  return rows.map((row, i) => ({
    personId: people[i] ?? '',
    checkinPath: row.checkinPath,
    confirmedAt: row.at ?? '',
    existing: row.existing,
    byCode: row.method === 'code',
  }));
}

/** Counts of the host's slot rows by state (the server lists rows, never names). */
export function slotCounts(rows: readonly HostSlotRow[]): {
  readonly open: number;
  readonly assigned: number;
  readonly checked_in: number;
} {
  const n = (s: HostSlotRow['state']) => rows.filter((r) => r.state === s).length;
  return { open: n('open'), assigned: n('assigned'), checked_in: n('checked_in') };
}

/** "Was here" is `present`; "Wasn't here" is `not_here` (the coordinator decides). */
export const outcomeOf = (answer: NotRunAnswer): NotRunOutcome =>
  answer === 'present' ? 'present' : 'not_here';

/** People grouped by outcome, `present` first, so each server call carries one outcome. */
export function byOutcome(
  answers: readonly { personId: string; answer: NotRunAnswer }[],
): readonly { outcome: NotRunOutcome; personIds: readonly string[] }[] {
  const order: readonly NotRunOutcome[] = ['present', 'not_here'];
  return order
    .map((outcome) => ({
      outcome,
      personIds: answers.filter((a) => outcomeOf(a.answer) === outcome).map((a) => a.personId),
    }))
    .filter((g) => g.personIds.length > 0);
}
