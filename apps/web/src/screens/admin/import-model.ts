import type { ImportIssue } from '../../api/types';

/** The most issues of one kind that are listed (IM-15); the count above them is always the whole count. */
export const ISSUES_SHOWN = 200;

export interface IssueGroup {
  readonly code: string;
  readonly total: number;
  readonly shown: readonly ImportIssue[];
}

/** Groups issues by code, in the order the codes first appear, with at most 200 listed in each. */
// @rule R-UX-089
export function groupIssues(issues: readonly ImportIssue[]): readonly IssueGroup[] {
  const by = new Map<string, ImportIssue[]>();
  for (const i of issues) by.set(i.code, [...(by.get(i.code) ?? []), i]);
  return [...by.entries()].map(([code, all]) => ({
    code,
    total: all.length,
    shown: all.slice(0, ISSUES_SHOWN),
  }));
}

/** A typed count must be exactly the number shown: "25", not "25 people" and not " 25 " (R-UX-089). */
// @rule R-UX-089
export function typedMatches(typed: string, n: number): boolean {
  return /^[0-9]{1,6}$/.test(typed) && Number(typed) === n;
}

export interface CommitState {
  readonly open: number;
  readonly roster: boolean;
  readonly attested: boolean;
  readonly removals: number;
  readonly typedRemovals: string;
  readonly needsSecond: boolean;
  readonly second: boolean;
  readonly additions: number;
  readonly typedAdditions: string;
}

/** The commit button is enabled only when every confirmation the server will ask for is given. */
export function canCommit(c: CommitState): boolean {
  if (c.open > 0) return false;
  if (!c.roster) return true;
  const removalsOk = c.removals === 0 || typedMatches(c.typedRemovals, c.removals);
  const secondOk = !c.needsSecond || c.second;
  const addOk = c.additions <= 20 || typedMatches(c.typedAdditions, c.additions);
  return c.attested && removalsOk && secondOk && addOk;
}
