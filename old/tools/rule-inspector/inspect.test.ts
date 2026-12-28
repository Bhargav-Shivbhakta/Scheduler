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
const IT2 = 'engines/x/b.integration.test.ts';
const UNIT = 'engines/x/a.test.ts';
const E2E = 'apps/web/e2e/a.spec.ts';
const LINT = 'tools/lint-rules/a.test.ts';

/** Every implemented fixture rule proven by tests of every kind it needs. */
const good: TagRef[] = [
  tag('R-AAA-001', IT),
  tag('R-AAA-004', UNIT),
  tag('R-AAA-004', IT2),
  tag('R-UX-001', E2E),
  tag('R-DOC-001', LINT),
];
const without = (id: string) => good.filter((t) => t.id !== id);

function run(over: Partial<InspectInput>): Finding[] {
  const base: InspectInput = {
    rules,
    testTags: good,
    codeTags: [],
    results: [],
    manual: [],
    requireRun: false,
  };
  return inspect({ ...base, ...over }).findings;
}
const errors = (f: Finding[], check: string) =>
  f.filter((x) => x.level === 'error' && x.check === check);
const ids = (f: Finding[]) => f.map((x) => x.ruleId).sort();

describe('Rule Inspector (a) tagged test required', () => {
  it('[R-CODE-024] passes when every implemented rule is fully proven', () => {
    expect(run({})).toEqual([]);
  });

  it('[R-CODE-024] fails an implemented rule with no tagged test', () => {
    expect(ids(errors(run({ testTags: [] }), 'a'))).toEqual([
      'R-AAA-001',
      'R-AAA-004',
      'R-DOC-001',
      'R-UX-001',
    ]);
  });

  it('[R-CODE-024] accepts an explicit PASS line as evidence for a DOC rule only', () => {
    const evidence = [
      tag('R-DOC-001', 'docs/verification/x.md'),
      tag('R-AAA-001', 'docs/verification/x.md'),
    ];
    const f = run({
      testTags: without('R-DOC-001').filter((t) => t.id !== 'R-AAA-001'),
      manual: evidence,
    });
    expect(errors(f, 'a').map((x) => x.ruleId)).toEqual(['R-AAA-001']);
    expect(errors(f, 'd').map((x) => x.ruleId)).toEqual(['R-AAA-001']);
  });
});

describe('Rule Inspector (b) and (c) tags and results', () => {
  it('[R-CODE-025] fails tags and @rule comments citing unknown or retired rules', () => {
    const f = errors(
      run({
        testTags: [...good, tag('R-ZZZ-999', UNIT), tag('R-AAA-003', UNIT)],
        codeTags: [tag('R-QQQ-123', 'a.ts')],
      }),
      'b',
    );
    expect(f.map((x) => x.ruleId)).toEqual(['R-ZZZ-999', 'R-AAA-003', 'R-QQQ-123']);
    expect(f[1]?.message).toMatch(/retired.*R-AAA-004/);
  });

  it('[R-CODE-024] fails a rule whose tagged test failed', () => {
    const f = errors(run({ results: [result('R-AAA-004', UNIT, 'failed')] }), 'c');
    expect(f.map((x) => x.ruleId)).toEqual(['R-AAA-004']);
  });
});

describe('Rule Inspector (d) critical rules', () => {
  it('[R-CODE-026] fails a critical rule proven only by a unit test', () => {
    const f = run({ testTags: [...without('R-AAA-001'), tag('R-AAA-001', UNIT)] });
    expect(ids(errors(f, 'd'))).toEqual(['R-AAA-001']);
  });

  it('[R-CODE-026] also fails (d) when a critical rule has no test at all', () => {
    const f = run({ testTags: without('R-AAA-001') });
    expect(ids(errors(f, 'a'))).toEqual(['R-AAA-001']);
    expect(ids(errors(f, 'd'))).toEqual(['R-AAA-001']);
  });

  it('[R-CODE-026] needs e2e, a11y or lint for a critical UX rule', () => {
    const f = run({ testTags: [...without('R-UX-001'), tag('R-UX-001', UNIT)] });
    expect(ids(errors(f, 'd'))).toEqual(['R-UX-001']);
  });

  it('[R-CODE-026] needs a lint-kind check for a critical process rule, not a unit test', () => {
    const f = run({ testTags: [...without('R-DOC-001'), tag('R-DOC-001', UNIT)] });
    expect(ids(errors(f, 'd'))).toEqual(['R-DOC-001']);
  });
});

describe('Rule Inspector (e) verify_by kinds and run checks', () => {
  it('[R-CODE-024] (e) errors when a verify_by kind has no matching test', () => {
    const f = run({ testTags: without('R-AAA-004').concat(tag('R-AAA-004', UNIT)) });
    expect(f).toEqual([
      expect.objectContaining({ level: 'error', check: 'e', ruleId: 'R-AAA-004' }),
    ]);
  });

  it('[R-CODE-024] with require-run, tests that did not run or were skipped fail', () => {
    const results = [result('R-AAA-001', IT, 'passed'), result('R-AAA-004', UNIT, 'skipped')];
    const f = errors(run({ results, requireRun: true }), 'run');
    expect(ids(f)).toEqual(['R-AAA-004', 'R-AAA-004', 'R-DOC-001', 'R-UX-001'].sort());
    expect(errors(run({ results }), 'run')).toEqual([]);
  });

  it('[R-CODE-024] fail-on-skipped rejects skipped results and .skip/.todo tags but not unrun tests', () => {
    const skipped = result('R-AAA-004', UNIT, 'skipped');
    const f = errors(run({ results: [skipped], failOnSkipped: true }), 'run');
    expect(f.map((x) => x.ruleId)).toEqual(['R-AAA-004']);
    const marked = [...without('R-DOC-001'), { ...tag('R-DOC-001', LINT), skipped: true }];
    expect(ids(errors(run({ testTags: marked, failOnSkipped: true }), 'run'))).toEqual([
      'R-DOC-001',
    ]);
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
  });
});

describe('Rule Inspector allow-not-run glob (T-40)', () => {
  const LOAD = 'apps/functions/src/slots.emulator.load.test.ts';
  const GLOB = '**/*.emulator.load.test.ts';
  const withLoad = [...good, tag('R-AAA-002', LOAD)];
  /** Every tagged test except the load test passed, so only the load test can be not-run. */
  const passedExceptLoad: TestResult[] = good.map((t) => result(t.id, t.file, 'passed'));

  it('[R-CODE-024] excuses a not-run load test whose file matches the glob', () => {
    const f = errors(
      run({
        testTags: withLoad,
        results: passedExceptLoad,
        requireRun: true,
        allowNotRunGlob: GLOB,
      }),
      'run',
    );
    expect(f).toEqual([]);
  });

  it('[R-CODE-024] still fails a not-run test whose file is outside the glob', () => {
    const other = [...good, tag('R-AAA-002', UNIT)];
    const f = run({
      testTags: other,
      results: passedExceptLoad,
      requireRun: true,
      allowNotRunGlob: GLOB,
    });
    expect(ids(errors(f, 'run'))).toEqual(['R-AAA-002']);
  });

  it('[R-CODE-024] without the glob, a not-run load test fails with require-run', () => {
    const f = run({ testTags: withLoad, results: passedExceptLoad, requireRun: true });
    expect(ids(errors(f, 'run'))).toEqual(['R-AAA-002']);
  });

  it('[R-CODE-024] never excuses a skipped load test', () => {
    const results = [...passedExceptLoad, result('R-AAA-002', LOAD, 'skipped')];
    const f = run({ testTags: withLoad, results, requireRun: true, allowNotRunGlob: GLOB });
    expect(ids(errors(f, 'run'))).toEqual(['R-AAA-002']);
  });
});
