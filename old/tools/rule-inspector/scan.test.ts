import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { idsIn, kindOf, listCodeFiles, scanRepo, scanSourceText, scanTestText } from './scan';

const fixture = (name: string) =>
  readFileSync(new URL(`./fixtures/${name}`, import.meta.url), 'utf8');

describe('scanning tags', () => {
  it('[R-CODE-024] finds tags in test titles only, including multi-tag groups', () => {
    const refs = scanTestText('a.test.ts', fixture('good.test.ts.fixture'));
    expect(refs.map((r) => `${r.id}@${r.line}`)).toEqual([
      'R-AAA-001@3',
      'R-AAA-004@4',
      'R-AAA-002@4',
    ]);
  });

  it('[R-CODE-024] marks .skip, .todo and .fixme tagged tests as skipped', () => {
    const text = [
      "it.skip('\x5bR-AAA-001] a', f);",
      "test.todo('\x5bR-AAA-002] b');",
      "it('\x5bR-AAA-004] c', f);",
    ].join('\n');
    expect(scanTestText('a.test.ts', text).map((r) => r.skipped)).toEqual([true, true, false]);
  });

  it('[R-CODE-025] finds tags on describe and test lines for unknown ids', () => {
    const refs = scanTestText('b.test.ts', fixture('bad.test.ts.fixture'));
    expect(refs.map((r) => r.id)).toEqual(['R-ZZZ-999', 'R-AAA-003']);
  });

  it('[R-CODE-024] finds @rule comments at the start of a line only', () => {
    const refs = scanSourceText('s.ts', fixture('source.ts.fixture'));
    expect(refs.map((r) => `${r.id}@${r.line}`)).toEqual([
      'R-AAA-001@1',
      'R-AAA-004@4',
      'R-AAA-002@4',
      'R-QQQ-123@7',
    ]);
    expect(idsIn('R-A-01 R-AB1-002')).toEqual(['R-AB1-002']);
  });
});

describe('classifying test files', () => {
  it('[R-CODE-026] classifies test files by kind', () => {
    expect(kindOf('x/a.rules.test.ts')).toBe('rules-test');
    expect(kindOf('x/rules-tests/a.test.ts')).toBe('rules-test');
    expect(kindOf('apps/web/e2e/a.a11y.spec.ts')).toBe('a11y');
    expect(kindOf('x/a.integration.test.ts')).toBe('integration');
    expect(kindOf('x/a.load.test.ts')).toBe('load');
    expect(kindOf('apps/web/e2e/a.spec.ts')).toBe('e2e');
    expect(kindOf('tools/lint-rules/a.test.ts')).toBe('lint');
    expect(kindOf('engines/a/a.test.ts')).toBe('unit');
  });
});

describe('scanning a repo tree', () => {
  it('[R-CODE-024] skips fixtures, node_modules and docs, and splits tests from sources', () => {
    const root = mkdtempSync(join(tmpdir(), 'inspector-'));
    for (const d of ['src', 'fixtures', 'node_modules/x', 'docs'])
      mkdirSync(join(root, d), { recursive: true });
    writeFileSync(join(root, 'src/a.ts'), '// @rule R-AAA-001\nexport const a = 1;\n');
    writeFileSync(join(root, 'src/a.test.ts'), "it('\x5bR-AAA-001] t', () => {});\n");
    for (const d of ['fixtures', 'node_modules/x', 'docs']) {
      writeFileSync(join(root, d, 'skip.test.ts'), "it('\x5bR-ZZZ-999] t', () => {});\n");
    }
    expect(listCodeFiles(root)).toEqual(['src/a.test.ts', 'src/a.ts']);
    const scan = scanRepo(root);
    expect(scan.testTags.map((t) => t.id)).toEqual(['R-AAA-001']);
    expect(scan.codeTags.map((t) => t.id)).toEqual(['R-AAA-001']);
  });
});
