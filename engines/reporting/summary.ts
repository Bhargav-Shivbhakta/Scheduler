import { localClock, localStamp } from './clock';
import type {
  PeriodPart,
  PersonSummary,
  ReportCopy,
  ShiftFact,
  Subtotal,
  SummaryRow,
} from './types';

export interface BuildInput {
  readonly facts: readonly ShiftFact[];
  readonly part: PeriodPart;
  readonly timeZone: string;
  readonly copy: ReportCopy;
  readonly unitName: string;
  readonly names: ReadonlyMap<string, string>;
  /** When the part's summary became ready; a change after it shows `Updated` (R13-6). */
  readonly readyAtMs: number;
  /** Add the field a worker uses to ask for a correction (own summary only). */
  readonly withContest: boolean;
}

const CHECKED = new Set(['present', 'corrected']);

const fill = (template: string, key: string, value: string) =>
  template.replaceAll(`{${key}}`, value);

function label(f: ShiftFact, copy: ReportCopy): string {
  const text = copy.statusLabels[f.status];
  return f.status === 'corrected' ? fill(text, 'role', f.confirmedByRole ?? 'admin') : text;
}

/** One shift as a row: only the listed fields, in the organization's zone (R13-12). */
export function rowOf(
  f: ShiftFact,
  b: Pick<BuildInput, 'timeZone' | 'copy' | 'readyAtMs' | 'withContest'>,
): SummaryRow {
  const a = localClock(f.startsAt, b.timeZone);
  const e = localClock(f.endsAt, b.timeZone);
  const open = f.changeableUntil !== null && f.status !== 'present' && f.status !== 'corrected';
  const row: SummaryRow = {
    course: f.course,
    title: f.title,
    date: a.date,
    scheduledStart: a.time,
    scheduledEnd: e.time,
    checkedInAt: f.checkedInAt === null ? null : localStamp(f.checkedInAt, b.timeZone),
    method: f.method,
    confirmedByRole: f.confirmedByRole,
    status: f.status,
    statusLabel: label(f, b.copy),
    minutes: f.creditMinutes,
    canChangeNote: open
      ? fill(b.copy.canChange, 'date', localStamp(f.changeableUntil as number, b.timeZone))
      : null,
    updatedNote:
      f.changedAt !== null && f.changedAt > b.readyAtMs
        ? fill(b.copy.updated, 'date', localStamp(f.changedAt, b.timeZone))
        : null,
  };
  return b.withContest && f.contestRef !== null ? { ...row, contestRef: f.contestRef } : row;
}

export function subtotal(facts: readonly ShiftFact[]): Subtotal {
  return {
    shifts: facts.length,
    scheduledMinutes: facts.reduce((n, f) => n + f.creditMinutes, 0),
    checkedInMinutes: facts
      .filter((f) => CHECKED.has(f.status))
      .reduce((n, f) => n + f.creditMinutes, 0),
  };
}

/**
 * Groups the month's shifts by worker. A worker appears only with a shift in THIS part; the part
 * subtotal and the month-to-date subtotal count this unit's shifts only (R13-8). No row or total
 * compares anything with a timesheet (R-RPT-010): there is no such input.
 */
// @rule R-RPT-016
export function buildPeople(b: BuildInput): PersonSummary[] {
  const from = Date.parse(b.part.startsAt);
  const to = Date.parse(b.part.endsAt);
  const inPart = (f: ShiftFact) => f.startsAt >= from && f.startsAt < to;
  const people = [...new Set(b.facts.filter(inPart).map((f) => f.personId))];
  return people
    .map((personId) => {
      const mine = b.facts
        .filter((f) => f.personId === personId)
        .sort((x, y) => x.startsAt - y.startsAt);
      const now = mine.filter(inPart);
      return {
        personId,
        displayName: b.names.get(personId) as string,
        rows: now.map((f) => rowOf(f, b)),
        part: subtotal(now),
        month: { ...subtotal(mine), monthKey: b.part.monthKey, monthClosed: b.part.closesMonth },
        totalsLabel: fill(b.copy.inUnitOnly, 'unit', b.unitName),
      };
    })
    .sort(
      (x, y) => x.displayName.localeCompare(y.displayName) || x.personId.localeCompare(y.personId),
    );
}
