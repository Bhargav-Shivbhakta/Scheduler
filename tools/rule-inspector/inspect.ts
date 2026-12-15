import { acceptedKinds, normalizeKind } from './config';
import {
  areaOf,
  atLeastImplemented,
  type Finding,
  type Rule,
  type TagRef,
  type TestRef,
  type TestResult,
} from './types';
import { kindOf } from './scan';

export interface InspectInput {
  readonly rules: readonly Rule[];
  readonly testTags: readonly TagRef[];
  readonly codeTags: readonly TagRef[];
  readonly results: readonly TestResult[];
  readonly manual: readonly TagRef[];
  readonly requireRun: boolean;
}

/** Joins source tags with report results; results with no source tag are kept too. */
export function buildTestRefs(tags: readonly TagRef[], results: readonly TestResult[]): TestRef[] {
  const status = new Map(results.map((r) => [`${r.file}\0${r.id}`, r.status]));
  const refs = new Map<string, TestRef>();
  for (const t of tags) {
    const key = `${t.file}\0${t.id}`;
    refs.set(key, { ...t, kind: kindOf(t.file), status: status.get(key) ?? 'not-run' });
  }
  for (const r of results) {
    const key = `${r.file}\0${r.id}`;
    if (!refs.has(key))
      refs.set(key, { id: r.id, file: r.file, line: 0, kind: kindOf(r.file), status: r.status });
  }
  return [...refs.values()];
}

function unknownRefFindings(
  rules: ReadonlyMap<string, Rule>,
  refs: readonly TagRef[],
  what: string,
): Finding[] {
  const out: Finding[] = [];
  for (const ref of refs) {
    const rule = rules.get(ref.id);
    const where = `${ref.file}:${ref.line}`;
    if (!rule)
      out.push({
        level: 'error',
        check: 'b',
        ruleId: ref.id,
        message: `${what} at ${where} cites unknown rule ${ref.id}`,
      });
    else if (rule.status === 'retired') {
      out.push({
        level: 'error',
        check: 'b',
        ruleId: ref.id,
        message: `${what} at ${where} cites retired rule ${ref.id} (superseded by ${rule.supersededBy})`,
      });
    }
  }
  return out;
}

function provesCritical(rule: Rule, tests: readonly TestRef[], manual: readonly TagRef[]): boolean {
  const accepted = acceptedKinds(areaOf(rule.id));
  if (tests.some((t) => accepted.includes(t.kind))) return true;
  return areaOf(rule.id) === 'DOC' && manual.length > 0;
}

function ruleFindings(rule: Rule, tests: readonly TestRef[], manual: readonly TagRef[]): Finding[] {
  const out: Finding[] = [];
  const fail = (check: Finding['check'], message: string) =>
    out.push({ level: 'error', check, ruleId: rule.id, message });
  for (const t of tests.filter((x) => x.status === 'failed'))
    fail('c', `tagged test failed: ${t.file}`);
  if (!atLeastImplemented(rule.status)) return out;
  const hasManual = rule.verifyBy.includes('manual') && manual.length > 0;
  if (tests.length === 0 && !hasManual) {
    fail('a', `status ${rule.status} but no tagged test`);
  } else if (
    rule.severity === 'critical' &&
    tests.length > 0 &&
    !provesCritical(rule, tests, manual)
  ) {
    fail(
      'd',
      `critical rule has no test of an accepted kind (${acceptedKinds(areaOf(rule.id)).join(', ')})`,
    );
  }
  for (const kind of rule.verifyBy.map(normalizeKind).filter((k) => k !== 'manual')) {
    if (!tests.some((t) => t.kind === kind)) {
      out.push({
        level: 'warning',
        check: 'e',
        ruleId: rule.id,
        message: `verify_by lists ${kind} but no tagged ${kind} test exists`,
      });
    }
  }
  return out;
}

// @rule R-CODE-024
// @rule R-CODE-025
// @rule R-CODE-026
export function inspect(input: InspectInput): { findings: Finding[]; tests: TestRef[] } {
  const byId = new Map(input.rules.map((r) => [r.id, r]));
  const tests = buildTestRefs(input.testTags, input.results);
  const findings = [
    ...unknownRefFindings(byId, tests, 'test tag'),
    ...unknownRefFindings(byId, input.codeTags, '@rule comment'),
  ];
  for (const rule of input.rules) {
    const own = tests.filter((t) => t.id === rule.id);
    const manual = input.manual.filter((m) => m.id === rule.id);
    findings.push(...ruleFindings(rule, own, manual));
  }
  if (input.requireRun) {
    for (const t of tests.filter((x) => x.status === 'not-run' || x.status === 'skipped')) {
      findings.push({
        level: 'error',
        check: 'run',
        ruleId: t.id,
        message: `tagged test did not run: ${t.file}:${t.line} (${t.status})`,
      });
    }
  }
  return { findings, tests };
}
