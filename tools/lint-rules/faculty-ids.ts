import type { RepoFile, Violation } from './types';

/** Nine contiguous digits. */
const NINE_DIGITS = /(?<![\w.-])\d{9}(?![\w-])/g;
/** Dashed groups of 3-3-3 or 3-2-4 digits (three-digit-pair lists with spaces are not IDs). */
const DASHED = /(?<![\w.-])(?:\d{3}-\d{3}-\d{3}|\d{3}-\d{2}-\d{4})(?![\w]|-\d)/g;
/** Digits right after an `id` / `emplid` label, with any dash or space grouping. */
const LABELLED = /(?<![A-Za-z])(?:emplid|id)(?![A-Za-z])[\s:#=_-]{0,3}(\d(?:[- ]?\d){8})(?!\d)/gi;
const ALLOWED = new Set(['123456789']);
// Lockfiles hold base64 hashes where nine digits can occur by chance.
const SKIPPED_FILES = new Set(['pnpm-lock.yaml']);

function candidates(line: string): string[] {
  const hits = [
    ...[...line.matchAll(NINE_DIGITS)].map((m) => m[0]),
    ...[...line.matchAll(DASHED)].map((m) => m[0]),
    ...[...line.matchAll(LABELLED)].map((m) => m[1] ?? ''),
  ];
  return hits.map((h) => h.replace(/\D/g, ''));
}

// @rule R-PRV-003
export function findFacultyIds(file: RepoFile): Violation[] {
  if (file.text === null || SKIPPED_FILES.has(file.path)) return [];
  const found: Violation[] = [];
  file.text.split('\n').forEach((line, i) => {
    const digits = [...new Set(candidates(line))].filter((d) => !ALLOWED.has(d));
    for (let k = 0; k < digits.length; k++) {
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
