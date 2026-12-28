import type { FixType, Issue, Severity } from './types';

export interface IssueSpec {
  readonly code: string;
  readonly severity: Severity;
  readonly row: number | null;
  readonly at: number | null;
  readonly column: string | null;
  readonly fixes: readonly FixType[];
}

/** An open issue with a stable ID (`code:row:column`); never carries cell text. */
export function makeIssue(spec: IssueSpec): Issue {
  const id = `${spec.code}:${spec.row ?? 0}:${spec.column ?? '-'}`;
  return { id, ...spec, status: 'open' };
}

export const fileIssue = (
  code: string,
  severity: Severity,
  fixes: readonly FixType[],
  column: string | null = null,
): Issue => makeIssue({ code, severity, row: null, at: null, column, fixes });
