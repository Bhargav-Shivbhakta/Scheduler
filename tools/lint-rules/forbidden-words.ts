import type { RepoFile, Violation } from './types';

/** Proctoring vocabulary, whole words only (so "example" or "visa" never match). */
export const FORBIDDEN_WORD_PATTERN =
  /\b(isas?|exams?|professors?|proctors?|proctoring|proctored)\b/gi;

export function isEngineFile(path: string): boolean {
  return path.startsWith('engines/');
}

// @rule R-CODE-011
export function findForbiddenWords(file: RepoFile): Violation[] {
  if (!isEngineFile(file.path) || file.text === null) return [];
  const found: Violation[] = [];
  file.text.split('\n').forEach((line, i) => {
    for (const m of line.matchAll(FORBIDDEN_WORD_PATTERN)) {
      found.push({
        check: 'forbidden-words',
        file: file.path,
        line: i + 1,
        message: `proctoring word "${m[0]}" is not allowed in engines/ (use organization, unit, event, slot, worker, host)`,
      });
    }
  });
  return found;
}
