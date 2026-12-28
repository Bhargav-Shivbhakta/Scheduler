import { toCsv } from './csv';
import type { Cell } from './csv';
import { invalidInput } from './errors';
import { parseUnitPath } from './guard';
import type { ReadResult } from './trail';
import type { PersonSummary, WeeklySummary } from './types';
import { weeklySummary } from './summary-read';
import type { SummaryDeps } from './summary-read';
import type { ReportScope } from './ports';
import { asRecord, requireId } from './validate';

export const CSV_COLUMNS = [
  'Name',
  'Course',
  'Title',
  'Date',
  'Scheduled start',
  'Scheduled end',
  'Checked in at',
  'How checked in',
  'Confirmed by',
  'Status',
  'Minutes',
  'Can still change',
  'Updated',
] as const;

const blank = (n: number): Cell[] => Array.from({ length: n }, () => '');

function totals(p: PersonSummary): Cell[][] {
  const line = (what: string, minutes: number): Cell[] => [
    p.displayName,
    '',
    `${what} ${p.totalsLabel}`,
    ...blank(7),
    minutes,
    '',
    '',
  ];
  return [
    line(p.totalHeadings.part, p.part.scheduledMinutes),
    line(p.totalHeadings.partCheckedIn, p.part.checkedInMinutes),
    line(p.totalHeadings.month, p.month.scheduledMinutes),
    line(p.totalHeadings.monthCheckedIn, p.month.checkedInMinutes),
  ];
}

function rowsOf(p: PersonSummary): Cell[][] {
  return p.rows.map((r) => [
    p.displayName,
    r.course,
    r.title,
    r.date,
    r.scheduledStart,
    r.scheduledEnd,
    r.checkedInAt,
    r.method,
    r.confirmedBy,
    r.statusLabel,
    r.minutes,
    r.canChangeNote,
    r.updatedNote,
  ]);
}

/**
 * The summary as CSV text. Row 1 is the "not a time record" notice (R13-2 b, R13-5 d), row 2 the
 * "Not final" banner when the summary is read before it is ready (L13-6), then the generated
 * time and the headings. Minutes are numbers written by this function; every text
 * cell is neutralised (R-RPT-007). The labels are the screen's labels (R-RPT-016).
 */
// @rule R-RPT-010
export function summaryToCsv(summary: WeeklySummary): string {
  const body = summary.people.flatMap((p) => [...rowsOf(p), ...totals(p)]);
  const banner = summary.banner === null ? [] : [[summary.banner]];
  return toCsv([[summary.notice], ...banner, [summary.generatedLabel], [...CSV_COLUMNS], ...body]);
}

export interface CsvFile {
  readonly fileName: string;
  readonly text: string;
  /** Where the file is stored; derived from IDs only. */
  readonly objectName: string;
}

/** The coordinator must confirm the handling notice before a file is made (R13-5 c). */
export function checkCsvInput(raw: unknown): Record<string, unknown> {
  const r = asRecord(raw);
  if (r === undefined || r['acknowledged'] !== true)
    throw invalidInput('Confirm how the file will be handled before you download it.');
  const rest = { ...r };
  delete rest['acknowledged'];
  return rest;
}

/**
 * Builds the export of one summary. The same read as `weeklySummary` (same role, same disclosure
 * with purpose `timesheet_review`, same refusal logging), so an export can never see more than the
 * screen. The file name never holds a person's name. The caller stores the text AFTER commit.
 */
// @rule R-RPT-007
export async function weeklySummaryCsv(
  rawCtx: unknown,
  rawInput: unknown,
  scope: ReportScope,
  deps: SummaryDeps & { readonly fileId: string },
): Promise<ReadResult<CsvFile>> {
  const input = checkCsvInput(rawInput);
  const fileId = requireId(deps.fileId, 'file');
  const read = await weeklySummary(rawCtx, input, scope, deps, 'exports');
  if (!read.ok) return read;
  const { orgId, unitId } = parseUnitPath(input['unitPath']);
  const s = read.value;
  return {
    ok: true,
    value: {
      fileName: `${deps.copy.filePrefix}-${unitId}-${s.weekKey}-${s.monthKey}.csv`,
      text: summaryToCsv(s),
      objectName: `exports/${orgId}/${unitId}/${fileId}.csv`,
    },
  };
}
