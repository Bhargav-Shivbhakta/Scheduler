import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

export interface PullRequestInfo {
  readonly labels: readonly string[];
  readonly body: string;
}

/** What the checkout offers: files added or modified by the PR, and file contents. */
export interface Checkout {
  readonly changed: readonly string[];
  readonly read: (path: string) => string | null;
}

const LEGAL_LINK = /docs\/legal\/reviews\/[\w.-]+\.md/g;
const VERDICT_LINE = /^.*\bverdict\b.*$/im;

function problemWith(path: string, checkout: Checkout): string | null {
  if (!checkout.changed.includes(path)) {
    return `${path} is not added or modified in this pull request (a review from an earlier change does not count)`;
  }
  const text = checkout.read(path);
  if (text === null) return `${path} does not exist in this checkout`;
  if (text.trim() === '') return `${path} is empty`;
  if (!VERDICT_LINE.test(text)) return `${path} has no "Verdict" line`;
  return null;
}

// @rule R-DOC-013
export function checkLegalReviewLink(pr: PullRequestInfo, checkout: Checkout): string | null {
  const isFeature = pr.labels.some((l) => l.trim().toLowerCase() === 'feature');
  if (!isFeature) return null;
  const links = [...new Set(pr.body.match(LEGAL_LINK) ?? [])];
  if (links.length === 0) {
    return 'A pull request labelled "feature" must link its legal review file (docs/legal/reviews/<file>.md) in the description.';
  }
  const problems = links.map((l) => problemWith(l, checkout));
  return problems.includes(null) ? null : (problems[0] ?? null);
}

/** Files added or modified between the base commit and HEAD (no shell; the SHA is validated). */
export function changedFiles(root: string, baseSha: string): string[] {
  if (!/^[0-9a-f]{40}$/.test(baseSha)) throw new Error('PR_BASE_SHA must be a full commit SHA');
  const out = execFileSync(
    'git',
    ['diff', '--name-only', '--diff-filter=AM', `${baseSha}...HEAD`],
    { cwd: root },
  );
  return out
    .toString('utf8')
    .split('\n')
    .filter((l) => l !== '');
}

export function diskCheckout(root: string, changed: readonly string[]): Checkout {
  const read = (p: string) =>
    existsSync(join(root, p)) ? readFileSync(join(root, p), 'utf8') : null;
  return { changed, read };
}

/** Reads PR_LABELS, PR_BODY and PR_BASE_SHA from the environment; never from argv or shell. */
export function runFromEnv(env: NodeJS.ProcessEnv, root = process.cwd()): number {
  const labels = (env['PR_LABELS'] ?? '').split(',').filter((l) => l !== '');
  const isFeature = labels.some((l) => l.trim().toLowerCase() === 'feature');
  const changed = isFeature ? changedFiles(root, env['PR_BASE_SHA'] ?? '') : [];
  const problem = checkLegalReviewLink(
    { labels, body: env['PR_BODY'] ?? '' },
    diskCheckout(root, changed),
  );
  if (problem) console.error(problem);
  return problem ? 1 : 0;
}

if (process.argv[1]?.endsWith('pr-legal-review.ts')) process.exitCode = runFromEnv(process.env);
