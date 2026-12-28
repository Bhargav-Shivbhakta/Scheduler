import { posix } from 'node:path';
import ts from 'typescript';
import type { RepoFile, Violation } from './types';

/** Where a folder may import from. An engine never knows another engine. The screens only know the address of the server. */
const MAY: readonly (readonly [RegExp, RegExp])[] = [
  [/^engines\/([^/]+)\//, /^(engines\/$1\/|platform\/|shared\/)/],
  [/^packs\/([^/]+)\//, /^(packs\/$1\/|engines\/[^/]+\/index|shared\/)/],
  [/^shared\//, /^shared\//],
  [/^platform\//, /^(platform\/|shared\/)/],
  [/^apps\/web\//, /^(apps\/web\/|shared\/)/],
  [/^apps\/functions\//, /^(apps\/functions\/|engines\/[^/]+\/index|packs\/[^/]+\/index|platform\/|shared\/)/],
  [/^tools\//, /^tools\//],
];

/** Every way to load a file: import, export from, import(), require(). */
export function importsOf(path: string, text: string): { to: string; line: number }[] {
  const source = ts.createSourceFile(path, text, ts.ScriptTarget.Latest, true);
  const out: { to: string; line: number }[] = [];
  const add = (node: ts.Node | undefined): void => {
    if (node && ts.isStringLiteralLike(node)) out.push({ to: node.text, line: source.getLineAndCharacterOfPosition(node.getStart(source)).line + 1 });
  };
  const visit = (node: ts.Node): void => {
    if (ts.isImportDeclaration(node) || ts.isExportDeclaration(node)) add(node.moduleSpecifier);
    if (ts.isImportTypeNode(node) && ts.isLiteralTypeNode(node.argument)) add(node.argument.literal);
    if (ts.isCallExpression(node) && (node.expression.kind === ts.SyntaxKind.ImportKeyword || node.expression.getText(source) === 'require')) add(node.arguments[0]);
    ts.forEachChild(node, visit);
  };
  visit(source);
  return out;
}

export function findBadImports(file: RepoFile): Violation[] {
  if (file.text === null || !/\.(ts|tsx|mjs)$/.test(file.path)) return [];
  const rule = MAY.find(([from]) => from.test(file.path));
  if (!rule) return [];
  const own = rule[0].exec(file.path)?.[1] ?? '';
  const allowed = new RegExp(rule[1].source.replace('$1', own));
  return importsOf(file.path, file.text).flatMap(({ to, line }) => {
    const local = to.startsWith('.') ? posix.normalize(posix.join(posix.dirname(file.path), to)) : to.startsWith('@quarters/') ? to.slice(10) : /^(old|engines|packs|apps|platform|shared|tools)\//.test(to) ? to : null;
    return local === null || allowed.test(local) ? [] : [{ check: 'borders', file: file.path, line, message: `may not use ${local}` }];
  });
}
