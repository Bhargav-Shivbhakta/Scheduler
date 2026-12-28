import { readdirSync, readFileSync } from 'node:fs';
import { join, relative } from 'node:path';
import type { TagRef, TestKind } from './types';

const ID = 'R-[A-Z0-9]+-\\d{3}';
const TAG_GROUP = new RegExp(`\\[(${ID}(?:\\s*,\\s*${ID})*)\\]`, 'g');
const TEST_CALL = /\b(?:it|test|describe)(?:\.\w+)*\s*\(|\)\s*\(\s*['"`]/;
const SKIP_CALL = /\b(?:it|test|describe)\.(?:skip|todo|fixme|skipIf)\b/;
const RULE_COMMENT = new RegExp(`^\\s*(?://|--)\\s*@rule\\s+(${ID}(?:\\s*,\\s*${ID})*)`);
const CODE_FILE = /\.(ts|tsx|js|mjs|sql)$/;
const TEST_FILE = /\.(test|spec)\.(ts|tsx|mjs)$/;
const SKIP_DIRS = new Set([
  'node_modules',
  'dist',
  '.tsbuild',
  'coverage',
  'fixtures',
  'design-system',
  '.git',
  '.github',
  'playwright-report',
  'test-results',
  'old',
]);

export function idsIn(text: string): string[] {
  return text.match(new RegExp(ID, 'g')) ?? [];
}

export function isTestFile(path: string): boolean {
  return TEST_FILE.test(path);
}

export function kindOf(path: string): TestKind {
  if (/\.db\.(test|spec)\./.test(path)) return 'db';
  if (/\.a11y\.(spec|test)\./.test(path)) return 'a11y';
  if (/\.integration\.(test|spec)\./.test(path)) return 'integration';
  if (/\.load\.(test|spec)\./.test(path)) return 'load';
  if (/\.e2e\.(test|spec)\.|\/e2e\//.test(path)) return 'e2e';
  if (path.startsWith('tools/')) return 'lint';
  return 'unit';
}

export function scanTestText(file: string, text: string): TagRef[] {
  const refs: TagRef[] = [];
  text.split('\n').forEach((line, i) => {
    if (/^\s*(\/\/|\*|\/\*)/.test(line) || !TEST_CALL.test(line)) return;
    for (const group of line.matchAll(TAG_GROUP)) {
      for (const id of idsIn(group[1] ?? '')) {
        refs.push({ id, file, line: i + 1, skipped: SKIP_CALL.test(line) });
      }
    }
  });
  return refs;
}

export function scanSourceText(file: string, text: string): TagRef[] {
  const refs: TagRef[] = [];
  text.split('\n').forEach((line, i) => {
    const m = RULE_COMMENT.exec(line);
    for (const id of idsIn(m?.[1] ?? '')) refs.push({ id, file, line: i + 1 });
  });
  return refs;
}

export function listCodeFiles(root: string, dir = root): string[] {
  const out: string[] = [];
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const full = join(dir, entry.name);
    if (entry.isDirectory()) {
      const atTop = dir === root && /^(docs|reports)$/.test(entry.name);
      if (!SKIP_DIRS.has(entry.name) && !atTop) out.push(...listCodeFiles(root, full));
    } else if (CODE_FILE.test(entry.name)) {
      out.push(relative(root, full).split('\\').join('/'));
    }
  }
  return out.sort();
}

export interface ScanResult {
  readonly testTags: TagRef[];
  readonly codeTags: TagRef[];
}

export function scanRepo(root: string): ScanResult {
  const testTags: TagRef[] = [];
  const codeTags: TagRef[] = [];
  for (const file of listCodeFiles(root)) {
    const text = readFileSync(join(root, file), 'utf8');
    if (isTestFile(file)) testTags.push(...scanTestText(file, text));
    else codeTags.push(...scanSourceText(file, text));
  }
  return { testTags, codeTags };
}
