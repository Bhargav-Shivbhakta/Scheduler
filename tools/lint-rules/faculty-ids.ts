import type { RepoFile, Violation } from './types';

/** Nine digits, optionally grouped 3-3-3 with dashes or spaces. */
const NINE_DIGITS = /(?<![\w.-])\d{9}(?![\w-])/g;
const GROUPED = /(?<![\w.-])\d{3}([- ])\d{3}\1\d{3}(?![\w]|-\d)/g;
const ALLOWED = new Set(['123456789']);
// Lockfiles hold base64 hashes where nine digits can occur by chance.
const SKIPPED_FILES = new Set(['pnpm-lock.yaml']);

function candidates(line: string): string[] {
  return [...line.matchAll(NINE_DIGITS), ...line.matchAll(GROUPED)].map((m) =>
    m[0].replace(/\D/g, ''),
  );
}

// @rule R-PRV-003
export function findFacultyIds(file: RepoFile): Violation[] {
  if (file.text === null || SKIPPED_FILES.has(file.path)) return [];
  const found: Violation[] = [];
  file.text.split('\n').forEach((line, i) => {
    for (const digits of candidates(line)) {
      if (ALLOWED.has(digits)) continue;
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
