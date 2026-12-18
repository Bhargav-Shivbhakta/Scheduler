import type { ImportIssue, ImportKind, ImportStatus } from '../../api/types';

/** The most issues of one kind that are listed (IM-15); the count above them is always the whole count. */
export const ISSUES_SHOWN = 200;

export interface IssueGroup {
  readonly code: string;
  readonly total: number;
  readonly shown: readonly ImportIssue[];
}

/** Groups issues by code, in the order the codes first appear, with at most 200 listed in each. */
// @rule R-UX-089
export function groupIssues(issues: readonly ImportIssue[]): readonly IssueGroup[] {
  const by = new Map<string, ImportIssue[]>();
  for (const i of issues) by.set(i.code, [...(by.get(i.code) ?? []), i]);
  return [...by.entries()].map(([code, all]) => ({
    code,
    total: all.length,
    shown: all.slice(0, ISSUES_SHOWN),
  }));
}

/** A typed count must be exactly the number shown: "25", not "25 people" and not " 25 " (R-UX-089). */
// @rule R-UX-089
export function typedMatches(typed: string, n: number): boolean {
  return /^[0-9]{1,6}$/.test(typed) && Number(typed) === n;
}

export interface CommitState {
  readonly open: number;
  readonly roster: boolean;
  readonly attested: boolean;
  readonly removals: number;
  readonly typedRemovals: string;
  readonly needsSecond: boolean;
  readonly second: boolean;
  readonly additions: number;
  readonly typedAdditions: string;
}

/** The commit button is enabled only when every confirmation the server will ask for is given. */
export function canCommit(c: CommitState): boolean {
  if (c.open > 0) return false;
  if (!c.roster) return true;
  const removalsOk = c.removals === 0 || typedMatches(c.typedRemovals, c.removals);
  const secondOk = !c.needsSecond || c.second;
  const addOk = c.additions <= 20 || typedMatches(c.typedAdditions, c.additions);
  return c.attested && removalsOk && secondOk && addOk;
}

const COURSE_FIELDS = [
  'subject',
  'catalog',
  'classNbr',
  'section',
  'component',
  'facultyId',
  'instructorEmail',
  'instructorName',
  'pattern',
  'timeStart',
  'timeEnd',
  'room',
  'enrollment',
  'mode',
] as const;

/** The fields each kind of file can map a column to (the import engine's own lists). */
export const FIELDS: Readonly<Record<ImportKind, readonly string[]>> = {
  schedule: COURSE_FIELDS,
  enrollment: COURSE_FIELDS,
  roster: ['displayName', 'email', 'classNbr', 'section', 'pattern', 'timeStart', 'timeEnd'],
};

/** The server takes at most this many column choices in one start. */
export const MAX_MAPPED = 80;

/** Spreadsheet column letters: 0 is A, 25 is Z, 26 is AA. */
export function columnLetter(index: number): string {
  let n = index;
  let out = '';
  do {
    out = String.fromCharCode(65 + (n % 26)) + out;
    n = Math.floor(n / 26) - 1;
  } while (n >= 0);
  return out;
}

/** The cells of a CSV file's first line, read in the browser to label the column choices only. */
export function headerCells(text: string): readonly string[] {
  const line = text.split(/\r?\n/, 1)[0] ?? '';
  const cells: string[] = [];
  let cell = '';
  let quoted = false;
  for (const ch of line) {
    if (ch === '"') quoted = !quoted;
    else if (ch === ',' && !quoted) {
      cells.push(cell);
      cell = '';
    } else cell += ch;
  }
  cells.push(cell);
  return cells.slice(0, MAX_MAPPED);
}

/** What goes to the server: column letter and field name for each column the person chose, nothing else. */
// @rule R-UX-089
export function buildMapping(chosen: Readonly<Record<string, string>>): Record<string, string> {
  return Object.fromEntries(Object.entries(chosen).filter(([, field]) => field !== ''));
}

/** A file over the server's limit (5 MB) is refused here before it is sent; the server checks it too. */
// @rule R-UX-089
export const tooLarge = (bytes: number, maxBytes: number): boolean => bytes > maxBytes;

/** Rows saved so far and rows to save, from what `imports.get` shows: the commit's counters and the staged count. */
export function progressOf(s: ImportStatus): { done: number; total: number } | undefined {
  const c = s.commit;
  const total = s.counts?.staged;
  if (c === null || total === undefined) return undefined;
  const done = c.added + c.changed + c.unchanged + c.removed + c.skipped + c.unmatched;
  return { done: Math.min(done, total), total };
}
