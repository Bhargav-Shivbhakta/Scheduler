import type { RepoFile, Violation } from './types';

/** So many lines in a row may not appear twice in the app. */
export const SAME_LINES = 10;
const APP = /^(apps|engines|packs|platform|shared|tools)\/.*\.(ts|tsx|css|sql)$/;
const TEST = /\.test\.tsx?$/;

type Line = { text: string; at: number };

/** Lines that say something: no imports, comments, empty lines or single brackets. Numbers, names and texts stay, so only real copies count. */
function telling(text: string): Line[] {
  return text
    .split('\n')
    .map((line, i) => ({ text: line.trim().replace(/\s+/g, ' '), at: i + 1 }))
    .filter(({ text: t }) => t.length > 3 && !/^(import|export \*|export \{|\/\/|\/?\*|--)/.test(t));
}

/** Finds the same block of lines in two places, also inside one file. Each copy is reported once. */
export function findCopies(files: readonly RepoFile[]): Violation[] {
  const first = new Map<string, { path: string; at: number; index: number }>();
  const found: Violation[] = [];
  for (const file of files.filter((f) => f.text !== null && APP.test(f.path) && !TEST.test(f.path))) {
    const lines = telling(file.text ?? '');
    let quietUntil = 0;
    for (let i = 0; i + SAME_LINES <= lines.length; i++) {
      const key = lines.slice(i, i + SAME_LINES).map((l) => l.text).join('\n');
      const seen = first.get(key);
      if (!seen) first.set(key, { path: file.path, at: lines[i]?.at ?? 1, index: i });
      else if (i >= quietUntil && !(seen.path === file.path && i - seen.index < SAME_LINES)) {
        found.push({ check: 'copies', file: file.path, line: lines[i]?.at ?? 1, message: `the same ${SAME_LINES} lines are in ${seen.path}:${seen.at}. Write it once` });
        quietUntil = i + SAME_LINES;
      }
    }
  }
  return found;
}
