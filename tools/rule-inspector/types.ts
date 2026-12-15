export const STATUS_ORDER = ['specified', 'designed', 'implemented', 'tested', 'verified'] as const;
export type Status = (typeof STATUS_ORDER)[number] | 'retired';
export type Severity = 'critical' | 'major' | 'minor';
export type TestKind = 'unit' | 'integration' | 'e2e' | 'rules-test' | 'load' | 'a11y' | 'lint';
export type RunStatus = 'passed' | 'failed' | 'skipped' | 'not-run';

export interface Rule {
  readonly id: string;
  readonly rule: string;
  readonly severity: Severity;
  readonly status: Status;
  readonly verifyBy: readonly string[];
  readonly design: readonly string[];
  readonly supersededBy: string | null;
}

/** A tag in a test title or an `@rule` comment, found by scanning source. */
export interface TagRef {
  readonly id: string;
  readonly file: string;
  readonly line: number;
  /** True when the tagged test call is `.skip`, `.todo`, `.fixme` or `.skipIf`. */
  readonly skipped?: boolean;
}

export interface TestRef extends TagRef {
  readonly kind: TestKind;
  readonly status: RunStatus;
}

/** Outcome of one tagged test, read from a test runner's JSON report. */
export interface TestResult {
  readonly file: string;
  readonly id: string;
  readonly status: Exclude<RunStatus, 'not-run'>;
}

export interface Finding {
  readonly level: 'error' | 'warning';
  readonly check: 'a' | 'b' | 'c' | 'd' | 'e' | 'run';
  readonly ruleId: string;
  readonly message: string;
}

export function areaOf(id: string): string {
  return id.split('-')[1] ?? '';
}

export function atLeastImplemented(status: Status): boolean {
  return (
    status !== 'retired' && STATUS_ORDER.indexOf(status) >= STATUS_ORDER.indexOf('implemented')
  );
}
