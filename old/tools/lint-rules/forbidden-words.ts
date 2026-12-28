import type { RepoFile, Violation } from './types';

/** Proctoring vocabulary, matched on whole words after identifiers are split into words. */
export const FORBIDDEN_WORDS: ReadonlySet<string> = new Set([
  'isa',
  'isas',
  'exam',
  'exams',
  'professor',
  'professors',
  'proctor',
  'proctors',
  'proctoring',
  'proctored',
]);

/** Look-alikes that are fine as whole words (they never split into a forbidden word). */
export const ALLOWED_WORDS: ReadonlySet<string> = new Set(['example', 'examples', 'examine']);

const TOKEN = /[A-Za-z0-9_-]+/g;

/**
 * Splits an identifier on `_`, `-`, digits and camel/Pascal case, keeping acronyms together:
 * `ISAHours` -> isa, hours; `examId` -> exam, id; `exam_room2` -> exam, room.
 */
export function splitIdentifier(token: string): string[] {
  return token
    .replace(/([a-z])([A-Z])/g, '$1 $2')
    .replace(/([A-Z]+)([A-Z][a-z])/g, '$1 $2')
    .split(/[^A-Za-z]+/)
    .filter((w) => w !== '')
    .map((w) => w.toLowerCase());
}

export function isEngineFile(path: string): boolean {
  return path.startsWith('engines/');
}

function wordsIn(line: string): string[] {
  const hits: string[] = [];
  for (const m of line.matchAll(TOKEN)) {
    for (const word of splitIdentifier(m[0])) {
      if (FORBIDDEN_WORDS.has(word) && !ALLOWED_WORDS.has(word)) hits.push(word);
    }
  }
  return hits;
}

// @rule R-CODE-011
export function findForbiddenWords(file: RepoFile): Violation[] {
  if (!isEngineFile(file.path) || file.text === null) return [];
  const found: Violation[] = [];
  file.text.split('\n').forEach((line, i) => {
    for (const word of wordsIn(line)) {
      found.push({
        check: 'forbidden-words',
        file: file.path,
        line: i + 1,
        message: `proctoring word "${word}" is not allowed in engines/ (use organization, unit, event, slot, worker, host)`,
      });
    }
  });
  return found;
}
