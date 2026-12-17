import type { RepoFile, Violation } from './types';

/** Source of every engine except Identity, tests and fakes excluded. */
const ENGINE_SOURCE = /^engines\/(?!identity\/)[^/]+\/(?!.*\.(?:test|fakes)\.ts$).*\.ts$/;
/**
 * Files that only BUILD a membership path to read it (a path helper or a read), never to write.
 * Each is listed by name so a new one needs a reviewer's eye (T-54 (12)).
 */
export const READ_ONLY_PATH_FILES: ReadonlySet<string> = new Set([
  'engines/attendance/decider.ts',
  'engines/booking/paths.ts',
  'engines/hours/paths.ts',
  'engines/hours/reads.ts',
  'engines/reporting/org-totals.ts',
  'engines/reporting/testing.reports.seed.ts',
  'engines/reporting/unit-reports.ts',
]);
/** A path or template that names the memberships collection. */
const MEMBERSHIP_PATH = /memberships\s*(?:\/|`|'|")/;

/**
 * Outside Identity no engine builds a membership path except the listed read-only helpers:
 * every membership write goes through the Identity engine. Import reads memberships with
 * `tx.listMemberships` only.
 */
export function findMembershipPaths(file: RepoFile): Violation[] {
  if (file.text === null || !ENGINE_SOURCE.test(file.path) || READ_ONLY_PATH_FILES.has(file.path))
    return [];
  const found: Violation[] = [];
  file.text.split('\n').forEach((line, i) => {
    if (MEMBERSHIP_PATH.test(line))
      found.push({
        check: 'membership-writes',
        file: file.path,
        line: i + 1,
        message: 'Only Identity builds membership paths; membership writes go through Identity',
      });
  });
  return found;
}

const HELPER = /\bmembershipPathOf\b/;
const WRITE = /\.(?:set|update|delete|create)\(/;

/**
 * The read-only path helpers (`membershipPathOf` in Booking and Hours) are for reads. This
 * flags a write call (`set`, `update`, `delete`, `create`) that takes the helper's result,
 * directly or through a variable it was assigned to. It is a line-level check: it cannot follow
 * a path passed through a function call, which stays an accepted risk (T-61 (7), L1).
 */
// @rule R-ACC-017
export function findMembershipHelperWrites(file: RepoFile): Violation[] {
  if (file.text === null || !ENGINE_SOURCE.test(file.path)) return [];
  const lines = file.text.split('\n');
  const names = new Set<string>();
  for (const line of lines) {
    const m = /\b(?:const|let|var)\s+(\w+)\s*(?::[^=]+)?=\s*[^;]*\bmembershipPathOf\b/.exec(line);
    if (m !== null) names.add(m[1] as string);
  }
  const found: Violation[] = [];
  lines.forEach((line, i) => {
    const window = lines.slice(Math.max(0, i - 2), i + 1).join(' ');
    const direct = HELPER.test(line) && WRITE.test(window);
    const viaName = [...names].some((n) =>
      new RegExp(`\\.(?:set|update|delete|create)\\(\\s*${n}\\b`).test(line),
    );
    if (direct || viaName)
      found.push({
        check: 'membership-helper-writes',
        file: file.path,
        line: i + 1,
        message: 'A membership path from a read-only helper must not reach a write call',
      });
  });
  return found;
}
