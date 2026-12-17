import type { RepoFile, Violation } from './types';

/** Source of the Import engine, tests and fakes excluded. */
const IMPORT_SOURCE = /^engines\/import\/(?!.*\.(?:test|fakes)\.ts$).*\.ts$/;
/** A path or template that names the memberships collection. */
const MEMBERSHIP_PATH = /memberships\s*(?:\/|`|'|")/;

/**
 * The Import engine reads memberships (`tx.listMemberships`) but never builds a membership path:
 * every membership write goes through the Identity engine.
 */
export function findMembershipPaths(file: RepoFile): Violation[] {
  if (file.text === null || !IMPORT_SOURCE.test(file.path)) return [];
  const found: Violation[] = [];
  file.text.split('\n').forEach((line, i) => {
    if (MEMBERSHIP_PATH.test(line))
      found.push({
        check: 'import-membership-writes',
        file: file.path,
        line: i + 1,
        message: 'Import must not build membership paths; membership writes go through Identity',
      });
  });
  return found;
}
