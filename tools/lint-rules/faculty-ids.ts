import type { RepoFile, Violation } from './types';

const NINE_DIGITS = /(?<![\w.])\d{9}(?![\w])/g;
const ALLOWED = new Set(['123456789']);
// Lockfiles hold base64 hashes where nine digits can occur by chance.
const SKIPPED_FILES = new Set(['pnpm-lock.yaml']);

// @rule R-PRV-003
export function findFacultyIds(file: RepoFile): Violation[] {
  if (file.text === null || SKIPPED_FILES.has(file.path)) return [];
  const found: Violation[] = [];
  file.text.split('\n').forEach((line, i) => {
    for (const m of line.matchAll(NINE_DIGITS)) {
      if (ALLOWED.has(m[0])) continue;
      found.push({
        check: 'faculty-ids',
        file: file.path,
        line: i + 1,
        message: 'nine-digit number looks like a faculty employee ID (use 123456789 in examples)',
      });
    }
  });
  return found;
}
