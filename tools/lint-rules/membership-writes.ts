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
