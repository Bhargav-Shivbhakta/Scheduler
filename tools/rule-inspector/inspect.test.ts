import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { parseCatalog } from './catalog';
import { inspect, type InspectInput } from './inspect';
import type { Finding, TagRef, TestResult } from './types';

const rules = parseCatalog(readFileSync(new URL('./fixtures/rules.yaml', import.meta.url), 'utf8'));
const tag = (id: string, file: string): TagRef => ({ id, file, line: 1 });
const result = (id: string, file: string, status: TestResult['status']): TestResult => ({
  id,
  file,
  status,
});
const IT = 'engines/x/a.integration.test.ts';
const UNIT = 'engines/x/a.test.ts';

function run(over: Partial<InspectInput>): Finding[] {
  const base: InspectInput = {
    rules,
    testTags: [],
    codeTags: [],
    results: [],
    manual: [],
    requireRun: false,
  };
  return inspect({ ...base, ...over }).findings;
}
const errors = (f: Finding[], check: string) =>
  f.filter((x) => x.level === 'error' && x.check === check);
const happy = [
  tag('R-AAA-001', IT),
  tag('R-AAA-004', UNIT),
  tag('R-UX-001', 'apps/web/e2e/a.a11y.spec.ts'),
];

describe('Rule Inspector checks', () => {
  it('[R-CODE-024] (a) fails an implemented rule with no tagged test', () => {
    const f = errors(run({ testTags: [] }), 'a');
    expect(f.map((x) => x.ruleId).sort()).toEqual([
      'R-AAA-001',
      'R-AAA-004',
      'R-DOC-001',
      'R-UX-001',
    ]);
  });

  it('[R-CODE-024] (a) ignores designed and retired rules and accepts manual evidence', () => {
    const f = run({ testTags: happy, manual: [tag('R-DOC-001', 'docs/verification/x.md')] });
    expect(errors(f, 'a')).toEqual([]);
  });

  it('[R-CODE-025] (b) fails tags and @rule comments citing unknown or retired rules', () => {
    const f = errors(
      run({
        testTags: [...happy, tag('R-ZZZ-999', UNIT), tag('R-AAA-003', UNIT)],
        codeTags: [tag('R-QQQ-123', 'a.ts')],
      }),
      'b',
    );
    expect(f.map((x) => x.ruleId)).toEqual(['R-ZZZ-999', 'R-AAA-003', 'R-QQQ-123']);
    expect(f[1]?.message).toMatch(/retired.*R-AAA-004/);
  });

  it('[R-CODE-024] (c) fails a rule whose tagged test failed', () => {
    const f = errors(run({ testTags: happy, results: [result('R-AAA-004', UNIT, 'failed')] }), 'c');
    expect(f).toHaveLength(1);
    expect(f[0]?.ruleId).toBe('R-AAA-004');
  });
});

describe('Rule Inspector critical-rule and run checks', () => {
  it('[R-CODE-026] (d) fails a critical rule proven only by a unit test', () => {
    const f = errors(
      run({ testTags: [tag('R-AAA-001', UNIT), tag('R-AAA-004', UNIT), happy[2] as TagRef] }),
      'd',
    );
    expect(f.map((x) => x.ruleId)).toEqual(['R-AAA-001']);
  });

  it('[R-CODE-026] (d) needs e2e, a11y or lint for a critical UX rule', () => {
    const f = errors(
      run({ testTags: [happy[0] as TagRef, happy[1] as TagRef, tag('R-UX-001', UNIT)] }),
      'd',
    );
    expect(f.map((x) => x.ruleId)).toEqual(['R-UX-001']);
  });

  it('[R-CODE-026] (d) needs a lint-kind check for a critical process rule, not a unit test', () => {
    const f = errors(run({ testTags: [...happy, tag('R-DOC-001', UNIT)] }), 'd');
    expect(f.map((x) => x.ruleId)).toEqual(['R-DOC-001']);
    const ok = run({ testTags: [...happy, tag('R-DOC-001', 'tools/lint-rules/a.test.ts')] });
    expect(errors(ok, 'd')).toEqual([]);
  });
});

describe('Rule Inspector warnings and run checks', () => {
  it('[R-CODE-024] (e) warns when a verify_by kind has no matching test', () => {
    const f = run({ testTags: happy }).filter((x) => x.check === 'e');
    expect(f.map((x) => x.ruleId)).toEqual(['R-AAA-004', 'R-UX-001']);
    expect(f[0]?.level).toBe('warning');
  });

  it('[R-CODE-024] with require-run, tests that did not run or were skipped fail', () => {
    const results = [result('R-AAA-001', IT, 'passed'), result('R-AAA-004', UNIT, 'skipped')];
    const f = errors(run({ testTags: happy, results, requireRun: true }), 'run');
    expect(f.map((x) => x.ruleId).sort()).toEqual(['R-AAA-004', 'R-UX-001']);
    expect(errors(run({ testTags: happy, results, requireRun: false }), 'run')).toEqual([]);
  });

  it('[R-CODE-024] keeps results that have no source tag', () => {
    const out = inspect({
      rules,
      testTags: [],
      codeTags: [],
      results: [result('R-AAA-001', IT, 'passed')],
      manual: [],
      requireRun: false,
    });
    expect(out.tests).toHaveLength(1);
    expect(errors(out.findings, 'a').map((x) => x.ruleId)).not.toContain('R-AAA-001');
  });
});
