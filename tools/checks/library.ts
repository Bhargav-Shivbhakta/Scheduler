import type { RepoFile, Violation } from './types';

/** Panels, pages and frames are made from the library. Only the library and look/ know how a button or a color looks. */
const MADE_FROM_LIBRARY = /^apps\/web\/src\/(panels|pages|frames)\/.*\.tsx?$/;
const OWN: readonly (readonly [RegExp, string])[] = [
  [/<(button|input|select|textarea|table|dialog)[\s>]/, 'its own control. Use a part from apps/web/src/parts'],
  [/\bstyle=\{/, 'its own style. Use a part'],
  [/#[0-9a-fA-F]{6}\b|#[0-9a-fA-F]{3}\b(?!\w)|\brgba?\(/, 'its own color. Colors are in look/colors.css'],
  [/\.css['"]/, 'its own style file'],
];

export function findOwnLooks(file: RepoFile): Violation[] {
  if (file.text === null || !MADE_FROM_LIBRARY.test(file.path) || /\.test\.tsx?$/.test(file.path)) return [];
  return file.text.split('\n').flatMap((line, i) => {
    const what = OWN.find(([pattern]) => pattern.test(line))?.[1];
    return what ? [{ check: 'library', file: file.path, line: i + 1, message: what }] : [];
  });
}
