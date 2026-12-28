import { columnLetter } from './columns';
import type { ColumnMap } from './columns';
import { checkEmail } from './email';
import type { Field } from './headers';
import { makeIssue } from './issues-make';
import { LARGE_ONLINE_MIN } from './limits';
import type { SheetRow } from './table';
import type { CourseRow, Issue } from './types';
import { cleanId, parseMeetings } from './values';

export const LECTURE_COMPONENTS: ReadonlySet<string> = new Set(['LEC', 'LED', 'LLC']);

export interface CourseContext {
  readonly columns: ColumnMap;
  readonly facultyEmails: ReadonlyMap<string, string>;
  readonly domains: readonly string[];
}

export interface CourseAnalysis {
  readonly rows: CourseRow[];
  readonly issues: Issue[];
}

const cell = (r: SheetRow, ctx: CourseContext, f: Field): string => {
  const col = ctx.columns.byField.get(f);
  return col === undefined ? '' : (r.cells[col] ?? '').trim();
};
const letter = (ctx: CourseContext, f: Field): string | null => {
  const col = ctx.columns.byField.get(f);
  return col === undefined ? null : columnLetter(col);
};

function rowIssue(
  code: string,
  r: SheetRow,
  at: number,
  col: string | null,
  fixes: Issue['fixes'],
) {
  return makeIssue({ code, severity: 'blocking', row: r.n, at, column: col, fixes });
}

interface Instructor {
  readonly email: string | null;
  readonly name: string | null;
  readonly issue: Issue | null;
}

function checked(
  raw: string,
  name: string | null,
  r: SheetRow,
  at: number,
  ctx: CourseContext,
): Instructor {
  const c = checkEmail(raw, ctx.domains);
  if (c.result === 'ok') return { email: c.email, name, issue: null };
  const col = letter(ctx, 'instructorEmail') ?? letter(ctx, 'facultyId');
  return {
    email: null,
    name,
    issue: rowIssue('EMAIL_DOMAIN', r, at, col, ['assign_instructor', 'skip_row']),
  };
}

/** Matches the instructor in memory; the faculty ID is never kept or echoed (R-IMP-010/011). */
// @rule R-IMP-010
// @rule R-IMP-011
function instructorOf(r: SheetRow, at: number, ctx: CourseContext): Instructor {
  const name = cell(r, ctx, 'instructorName') || null;
  const given = cell(r, ctx, 'instructorEmail');
  const id = cleanId(cell(r, ctx, 'facultyId'));
  if (given !== '') return checked(given, name, r, at, ctx);
  const matched = id === '' ? undefined : ctx.facultyEmails.get(id);
  if (matched !== undefined) return checked(matched, name, r, at, ctx);
  if (id === '' && name === null) return { email: null, name, issue: null };
  const col = letter(ctx, 'facultyId') ?? letter(ctx, 'instructorName');
  const open = makeIssue({
    code: 'INSTRUCTOR_UNMATCHED',
    severity: 'review',
    row: r.n,
    at,
    column: col,
    fixes: ['assign_instructor', 'accept'],
  });
  return { email: null, name, issue: open };
}

function countOf(
  r: SheetRow,
  at: number,
  ctx: CourseContext,
): { n: number | null; issue: Issue | null } {
  const text = cell(r, ctx, 'enrollment');
  if (text === '') return { n: null, issue: null };
  const n = Number(text.replace(/\.0+$/, ''));
  if (Number.isSafeInteger(n) && n >= 0) return { n, issue: null };
  return { n: null, issue: rowIssue('BAD_COUNT', r, at, letter(ctx, 'enrollment'), ['skip_row']) };
}

function buildRow(r: SheetRow, at: number, ctx: CourseContext, issues: Issue[]): CourseRow {
  const component = cell(r, ctx, 'component').toUpperCase();
  const meet = parseMeetings(
    cell(r, ctx, 'pattern'),
    cell(r, ctx, 'timeStart'),
    cell(r, ctx, 'timeEnd'),
  );
  if (!meet.ok) issues.push(rowIssue('BAD_TIME', r, at, letter(ctx, meet.column), ['skip_row']));
  const who = instructorOf(r, at, ctx);
  if (who.issue !== null) issues.push(who.issue);
  const count = countOf(r, at, ctx);
  if (count.issue !== null) issues.push(count.issue);
  const room = cell(r, ctx, 'room');
  const online = /^online$/i.test(room) || /^online/i.test(cell(r, ctx, 'mode'));
  return {
    n: r.n,
    key: '',
    subject: cell(r, ctx, 'subject').toUpperCase(),
    catalog: cell(r, ctx, 'catalog').toUpperCase(),
    classNbr: cleanId(cell(r, ctx, 'classNbr')),
    section: cleanId(cell(r, ctx, 'section')),
    component,
    instructorEmail: who.email,
    instructorName: who.name,
    meetings: meet.ok ? meet.meetings : [],
    noFixedTime: meet.ok ? meet.noFixedTime : false,
    room: online || room === '' ? null : room,
    enrollment: count.n,
    online,
    noEvents: !LECTURE_COMPONENTS.has(component),
    confirmedInPerson: false,
    skipped: false,
    merged: false,
  };
}

/** Rows of a schedule or enrollment file; instructor and size checks are in `lectureIssues`. */
export function courseRows(rows: readonly SheetRow[], ctx: CourseContext): CourseAnalysis {
  const issues: Issue[] = [];
  const out = rows.map((r, at) => buildRow(r, at, ctx, issues));
  return { rows: out, issues };
}

/** Lectures with no instructor (R-IMP-008) and large ONLINE lectures (R-IMP-009). */
// @rule R-IMP-008
// @rule R-IMP-009
export function lectureIssues(
  rows: readonly CourseRow[],
  ctx: CourseContext,
  existing: readonly Issue[],
): Issue[] {
  const flagged = new Set(
    existing
      .filter((i) => i.code.startsWith('INSTRUCTOR') || i.code === 'EMAIL_DOMAIN')
      .map((i) => i.at),
  );
  const out: Issue[] = [];
  rows.forEach((row, at) => {
    if (!LECTURE_COMPONENTS.has(row.component)) return;
    const base = { row: row.n, at, severity: 'review' as const };
    const none = row.instructorEmail === null && row.instructorName === null;
    if (none && !flagged.has(at))
      out.push(
        makeIssue({
          ...base,
          code: 'NO_INSTRUCTOR',
          column: null,
          fixes: ['assign_instructor', 'mark_no_events', 'accept'],
        }),
      );
    if (row.online && (row.enrollment ?? 0) >= LARGE_ONLINE_MIN)
      out.push(
        makeIssue({
          ...base,
          code: 'LARGE_ONLINE',
          column: letter(ctx, 'room'),
          fixes: ['confirm_in_person', 'mark_no_events', 'accept'],
        }),
      );
  });
  return out;
}
