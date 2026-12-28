import { findFacultyIds } from './faculty-ids';
import { findForbiddenFiles } from './forbidden-files';
import { findForbiddenWords } from './forbidden-words';
import { findMembershipHelperWrites, findMembershipPaths } from './membership-writes';
import type { RepoFile, Violation } from './types';

/** design-system/ is a generated snapshot: only the scan-everything checks read it. */
const SCAN_EVERYTHING = [findForbiddenFiles, findFacultyIds];

export function runChecks(files: readonly RepoFile[]): Violation[] {
  const out: Violation[] = [];
  for (const file of files) {
    for (const check of SCAN_EVERYTHING) out.push(...check(file));
    if (!file.path.startsWith('design-system/'))
      out.push(
        ...findForbiddenWords(file),
        ...findMembershipPaths(file),
        ...findMembershipHelperWrites(file),
      );
  }
  return out;
}

export function formatViolation(v: Violation): string {
  const where = v.line === undefined ? v.file : `${v.file}:${v.line}`;
  return `[${v.check}] ${where}: ${v.message}`;
}
