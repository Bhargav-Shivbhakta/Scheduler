import { fmt, S } from '../../copy';
import type { PersonSummary, SummaryRow } from '../../api/types';
import { calendarDate } from './admin-model';

export const PAGE_SIZE = 50;

/** The people of one page, sorted by name A to Z (the server's order is not relied on). */
// @rule R-UX-087
export function pageOf(people: readonly PersonSummary[], page: number): readonly PersonSummary[] {
  const sorted = [...people].sort((a, b) => a.displayName.localeCompare(b.displayName));
  return sorted.slice(page * PAGE_SIZE, (page + 1) * PAGE_SIZE);
}

export const pageCount = (people: readonly PersonSummary[]): number =>
  Math.max(1, Math.ceil(people.length / PAGE_SIZE));

/** "Dec 14, 2026 to Dec 20, 2026": the dates of one part of a week. */
export const partLabel = (start: string, end: string): string =>
  fmt(S.admin.summary.partOf, { start: calendarDate(start), end: calendarDate(end) });

/**
 * "Checked in at 9:07, after the exam started" only for the coordinator's own department, only
 * for a check-in by the ISA's own code (never Mark present, a walk-in or a not-run confirmation),
 * and as plain text: no count, total, column, sort or filter (L3-8, P-66 (2), R-CHK-035).
 */
// @rule R-UX-098
export function lateNote(row: SummaryRow, own: boolean): string | null {
  if (!own || row.lateAt === undefined) return null;
  if (row.method !== S.admin.summary.methodLabels.code) return null;
  return fmt(S.admin.summary.afterStart, { time: row.lateAt });
}

/** The headings of a person's totals with the month's name and "in {unit} only" filled in. */
export function totalLines(p: PersonSummary, unit: string, month: string): readonly string[] {
  const fill = (s: string) => s.replace('{month}', month).replace('{unit}', unit);
  const tag = fill(p.totalsLabel);
  const h = p.totalHeadings;
  const lines: readonly (readonly [string, number])[] = [
    [h.part, p.part.scheduledMinutes],
    [h.partCheckedIn, p.part.checkedInMinutes],
    [h.month, p.month.scheduledMinutes],
    [h.monthCheckedIn, p.month.checkedInMinutes],
  ];
  return lines.map(([label, minutes]) => `${fill(label)}: ${minutes} min ${tag}`);
}
