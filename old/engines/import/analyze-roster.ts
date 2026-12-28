import { columnIssues } from './analyze';
import { columnLetter } from './columns';
import type { ColumnMap } from './columns';
import { checkEmail } from './email';
import { ImportError } from './errors';
import type { Field } from './headers';
import { makeIssue } from './issues-make';
import { MAX_ISSUES, MAX_PATTERNS, MAX_SECTIONS } from './limits';
import type { SheetRow, Table } from './table';
import type { Issue, RosterPerson, RosterSection } from './types';
import { cleanId, parseMeetings } from './values';

export interface RosterAnalysis {
  readonly staged: RosterPerson[];
  readonly issues: Issue[];
}

interface Acc {
  n: number;
  emailLower: string;
  displayName: string;
  sections: RosterSection[];
}

const cellOf = (r: SheetRow, c: ColumnMap, f: Field): string => {
  const col = c.byField.get(f);
  return col === undefined ? '' : (r.cells[col] ?? '').trim();
};
const letterOf = (c: ColumnMap, f: Field): string | null => {
  const col = c.byField.get(f);
  return col === undefined ? null : columnLetter(col);
};

function sectionOf(
  r: SheetRow,
  c: ColumnMap,
): { section: RosterSection | null; bad: Field | null } {
  const classNbr = cleanId(cellOf(r, c, 'classNbr'));
  if (classNbr === '') return { section: null, bad: null };
  const meet = parseMeetings(
    cellOf(r, c, 'pattern'),
    cellOf(r, c, 'timeStart'),
    cellOf(r, c, 'timeEnd'),
  );
  if (!meet.ok) return { section: null, bad: meet.column };
  const section = cleanId(cellOf(r, c, 'section'));
  return {
    section: { classNbr, section, meetings: meet.meetings, noFixedTime: meet.noFixedTime },
    bad: null,
  };
}

function identity(
  r: SheetRow,
  c: ColumnMap,
  domains: readonly string[],
): { code: string; col: Field } | null {
  const e = checkEmail(cellOf(r, c, 'email'), domains);
  if (e.result === 'invalid') return { code: 'BAD_EMAIL', col: 'email' };
  if (e.result === 'domain') return { code: 'EMAIL_DOMAIN', col: 'email' };
  return cellOf(r, c, 'displayName') === '' ? { code: 'BAD_NAME', col: 'displayName' } : null;
}

interface Builder {
  readonly people: Map<string, Acc & { at: number }>;
  readonly issues: Issue[];
  readonly columns: ColumnMap;
}

function flag(b: Builder, who: Acc & { at: number }, code: string, col: Field): void {
  const issue = makeIssue({
    code,
    severity: 'blocking',
    row: who.n,
    at: who.at,
    column: letterOf(b.columns, col),
    fixes: ['skip_row'],
  });
  if (!b.issues.some((i) => i.id === issue.id)) b.issues.push(issue);
}

function personFor(b: Builder, r: SheetRow, email: string, name: string) {
  const known = b.people.get(email);
  if (known !== undefined) return known;
  const who = { n: r.n, emailLower: email, displayName: name, sections: [], at: b.people.size };
  b.people.set(email, who);
  return who;
}

function addRow(b: Builder, r: SheetRow, domains: readonly string[]): void {
  const email = checkEmail(cellOf(r, b.columns, 'email'), domains).email;
  const who = personFor(b, r, email, cellOf(r, b.columns, 'displayName'));
  const bad = identity(r, b.columns, domains);
  if (bad !== null) return flag(b, who, bad.code, bad.col);
  const { section, bad: col } = sectionOf(r, b.columns);
  if (col !== null) flag(b, who, 'BAD_TIME', col);
  const same = (x: RosterSection, y: RosterSection) =>
    x.classNbr === y.classNbr && x.section === y.section;
  if (section !== null && !who.sections.some((x) => same(x, section))) who.sections.push(section);
  const patterns = new Set(who.sections.flatMap((x) => x.meetings.map((m) => JSON.stringify(m))));
  if (who.sections.length > MAX_SECTIONS || patterns.size > MAX_PATTERNS)
    flag(b, who, 'TOO_MANY_SECTIONS', 'classNbr');
}

/**
 * The worker roster: only display name, university email and enrolled sections are read; rows of
 * one email are grouped (R-IMP-013). A bad row blocks its person until the admin skips it.
 */
// @rule R-IMP-013
export function analyzeRoster(
  table: Table,
  columns: ColumnMap,
  domains: readonly string[],
): RosterAnalysis & { all: Issue[] } {
  const b: Builder = { people: new Map(), issues: [], columns };
  for (const r of table.rows) addRow(b, r, domains);
  const staged = [...b.people.values()].map((p) => ({
    n: p.n,
    emailLower: p.emailLower,
    displayName: p.displayName,
    sections: p.sections,
    skipped: false,
  }));
  const all = [...columnIssues('roster', table, columns), ...b.issues];
  if (all.length > MAX_ISSUES)
    throw new ImportError('TOO_MANY_ISSUES', 'The file has too many problems to review.');
  return { staged, issues: b.issues, all };
}
