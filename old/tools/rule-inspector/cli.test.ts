import { cpSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it, vi } from 'vitest';
import { main, parseArgs } from './cli';
import { manualEvidence } from './evidence';

function makeRoot(testBody: string): string {
  const root = mkdtempSync(join(tmpdir(), 'inspector-cli-'));
  mkdirSync(join(root, 'docs/rules'), { recursive: true });
  mkdirSync(join(root, 'docs/verification'), { recursive: true });
  mkdirSync(join(root, 'tools/x'), { recursive: true });
  cpSync(new URL('./fixtures/rules.yaml', import.meta.url), join(root, 'docs/rules/rules.yaml'));
  mkdirSync(join(root, 'engines/x'), { recursive: true });
  writeFileSync(join(root, 'engines/x/a.integration.test.ts'), testBody);
  const files: Record<string, string> = {
    'engines/x/a.test.ts': "it('\x5bR-AAA-004] u', () => {});",
    'apps/web/e2e/a.spec.ts': "test('\x5bR-UX-001] c', () => {});",
    'tools/x/a.test.ts': "it('\x5bR-DOC-001] d', () => {});",
  };
  for (const [path, body] of Object.entries(files)) {
    mkdirSync(join(root, path, '..'), { recursive: true });
    writeFileSync(join(root, path), body);
  }
  return root;
}

const GOOD = ["it('\x5bR-AAA-001] a', () => {});", "it('\x5bR-AAA-004] b', () => {});"].join('\n');

describe('rule-inspector CLI', () => {
  it('\x5bR-CODE-024] exits 0 on a consistent repo and writes the report on request', () => {
    const root = makeRoot(GOOD);
    vi.spyOn(console, 'log').mockImplementation(() => undefined);
    expect(main(['--root', root, '--report'])).toBe(0);
    expect(readFileSync(join(root, 'docs/rules/report.md'), 'utf8')).toContain('R-AAA-001');
  });

  it('\x5bR-CODE-025] exits 1 when a test cites an unknown rule', () => {
    const root = makeRoot(`${GOOD}\nit('\x5bR-ZZZ-999] x', () => {});`);
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    vi.spyOn(console, 'log').mockImplementation(() => undefined);
    expect(main(['--root', root])).toBe(1);
  });

  it('[R-CODE-024] parses arguments and rejects unknown ones', () => {
    const args = parseArgs([
      '--root',
      '/r',
      '--results',
      'a.json',
      '--results',
      'b.json',
      '--require-run',
    ]);
    expect(args.results).toHaveLength(2);
    expect(args.requireRun).toBe(true);
    expect(args.rules).toBe('/r/docs/rules/rules.yaml');
    expect(() => parseArgs(['--wat'])).toThrow(/Unknown/);
  });

  it('[R-CODE-026] counts only explicit PASS lines in dated current-phase verification files as manual evidence', () => {
    const root = makeRoot(GOOD);
    writeFileSync(
      join(root, 'docs/verification/2026-12-20-check.md'),
      '- R-DOC-001: PASS\nR-DOC-004 was discussed.\nR-DOC-005: FAIL',
    );
    writeFileSync(join(root, 'docs/verification/2026-01-01-old.md'), 'R-DOC-002: PASS');
    writeFileSync(join(root, 'docs/verification/notes.md'), 'R-DOC-003: PASS');
    expect(manualEvidence(root).map((r) => r.id)).toEqual(['R-DOC-001']);
    expect(manualEvidence(join(root, 'nope'))).toEqual([]);
  });
});

describe('rule-inspector CLI allow-not-run flag', () => {
  it('[R-CODE-024] reads --allow-not-run-glob and rejects it without a value', () => {
    const args = parseArgs(['--allow-not-run-glob', '**/*.emulator.load.test.ts']);
    expect(args.allowNotRunGlob).toBe('**/*.emulator.load.test.ts');
    expect(parseArgs([]).allowNotRunGlob).toBeUndefined();
    expect(() => parseArgs(['--allow-not-run-glob'])).toThrow(/needs a value/);
  });
});
