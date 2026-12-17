import { csvOf, put, ROSTER_HEADER, SCHEDULE_HEADER, sched } from './fixtures.fakes';
import { applyFix } from './fix';
import { commitImport } from './commit';
import { listIssues } from './issues';
import { startImport } from './start';
import type { StartResult } from './start';
import { makeWorld, ORG, UNIT_PATH } from './testing.fakes';
import type { World } from './testing.fakes';

export const TERM = { name: 'Spring 2027', startsOn: '2027-01-19', endsOn: '2027-05-14' };
export const TERM_ID = 't2027s';

export const lecture = (nbr: string, extra: Record<number, string> = {}): readonly string[] =>
  sched({
    0: 'CS',
    1: '160',
    2: nbr,
    3: '01',
    4: 'LEC',
    5: '0012345',
    6: 'MW',
    7: '09:30 AM',
    8: '10:45 AM',
    9: 'GMCS 333',
    10: '40',
    ...extra,
  });

export function worldWithDirectory(): World {
  const w = makeWorld();
  w.directory.map.set('0012345', 'prof.one@campus.test');
  w.directory.map.set('0023456', 'prof.two@campus.test');
  return w;
}

let counter = 0;

/** The faculty file that comes with a schedule, made from the test directory. */
export function hostsFile(w: World): string {
  const rows = [...w.directory.map].map(([id, email]) => [id, email]);
  return put(w.files, csvOf([['Faculty ID', 'University Email'], ...rows]), `h${++counter}`);
}
export async function start(
  w: World,
  kind: 'schedule' | 'enrollment' | 'roster',
  rows: readonly (readonly string[])[],
  extra: Record<string, unknown> = {},
): Promise<StartResult> {
  const ref = put(w.files, csvOf(rows), `f${++counter}`);
  const roster = kind === 'roster' ? { defaultGradingMinutesPerWeek: 600 } : {};
  const hosts = kind !== 'roster' && w.directory.map.size > 0 ? { hostsFileRef: hostsFile(w) } : {};
  return startImport(
    w.admin,
    {
      unitPath: UNIT_PATH,
      kind,
      fileRef: ref,
      termId: TERM_ID,
      term: TERM,
      ...roster,
      ...hosts,
      ...extra,
    },
    w.deps,
  );
}

export const startSchedule = (w: World, rows: readonly (readonly string[])[] = [lecture('1001')]) =>
  start(w, 'schedule', [SCHEDULE_HEADER, ...rows]);

export const person = (
  name: string,
  email: string,
  sections: readonly (readonly string[])[] = [],
): string[][] =>
  sections.length === 0
    ? [[name, email, '', '', '', '', '']]
    : sections.map((s) => [name, email, ...s]);

export const section = (
  classNbr: string,
  days = 'MW',
  from = '09:30 AM',
  to = '10:45 AM',
): string[] => [classNbr, '01', days, from, to];

export const startRoster = (
  w: World,
  rows: readonly (readonly string[])[],
  extra: Record<string, unknown> = {},
) => start(w, 'roster', [ROSTER_HEADER, ...rows], extra);

/** Accepts every open review issue and returns the job's remaining open count. */
export async function acceptAll(w: World, importId: string): Promise<number> {
  const list = await listIssues(w.admin, UNIT_PATH, importId, w.deps);
  for (const i of list.issues.filter((x) => x.status === 'open' && x.severity === 'review'))
    await applyFix(
      w.admin,
      { unitPath: UNIT_PATH, importId, issueId: i.id, fix: { type: 'accept' } },
      w.deps,
    );
  return (await listIssues(w.admin, UNIT_PATH, importId, w.deps)).open;
}

export const docsUnder = (w: World, prefix: string): string[] =>
  w.db.under(`orgs/${ORG}/${prefix}`);

/** Runtime that fails the (n+1)th transaction from now, once, as a crash would. */
export function crashAfter(w: World, n: number): World {
  let left = n;
  const inner = w.deps.runtime;
  const runtime = {
    transact: <T>(fn: Parameters<typeof inner.transact<T>>[0]): Promise<T> => {
      if (left-- === 0) return Promise.reject(new Error('CRASH'));
      return inner.transact(fn);
    },
  };
  return { ...w, deps: { ...w.deps, runtime } };
}

export const auditActions = (w: World): string[] =>
  w.db
    .under(`orgs/${ORG}/audit/`)
    .map((p) => (w.db.at(p) as { action: string }).action)
    .sort();

/** Commits an import with the roster attestation and the typed add count already given. */
export async function commitRoster(
  w: World,
  importId: string,
  extra: Record<string, unknown> = {},
) {
  const job = w.db.at<{ additions?: number }>(`${UNIT_PATH}/imports/${importId}`);
  const input = {
    unitPath: UNIT_PATH,
    importId,
    attestStudentEmployees: true,
    confirmAdditions: job?.additions ?? 0,
    ...extra,
  };
  return commitImport(w.admin, input, w.deps);
}
