import ts from 'typescript';
import type { RepoFile, Violation } from './types';

const FILE_LINES = 400;
const FUNCTION_LINES = 40;
const CODE = /\.(ts|tsx|mjs|sql|css)$/;

/** Files up to 400 lines, functions up to 40 (decision N-54). Test groups may be longer. */
export function findTooLong(file: RepoFile): Violation[] {
  if (file.text === null || !CODE.test(file.path)) return [];
  const found: Violation[] = [];
  const lines = file.text.replace(/\n$/, '').split('\n').length;
  if (lines > FILE_LINES) found.push({ check: 'size', file: file.path, line: 1, message: `${lines} lines, at most ${FILE_LINES}` });
  if (/\.tsx?$/.test(file.path) && !/\.test\.tsx?$/.test(file.path)) found.push(...longFunctions(file.path, file.text));
  return found;
}

function longFunctions(path: string, text: string): Violation[] {
  const source = ts.createSourceFile(path, text, ts.ScriptTarget.Latest, true);
  const found: Violation[] = [];
  const line = (at: number): number => source.getLineAndCharacterOfPosition(at).line + 1;
  const visit = (node: ts.Node): void => {
    if (ts.isFunctionLike(node)) {
      const from = line(node.getStart(source));
      const length = line(node.getEnd()) - from + 1;
      if (length > FUNCTION_LINES) found.push({ check: 'size', file: path, line: from, message: `a function of ${length} lines, at most ${FUNCTION_LINES}` });
    }
    ts.forEachChild(node, visit);
  };
  visit(source);
  return found;
}
