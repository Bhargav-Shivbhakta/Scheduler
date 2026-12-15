import { existsSync } from 'node:fs';
import { join } from 'node:path';

export interface PullRequestInfo {
  readonly labels: readonly string[];
  readonly body: string;
}

const LEGAL_LINK = /docs\/legal\/reviews\/[\w.-]+\.md/g;

// @rule R-DOC-013
export function checkLegalReviewLink(
  pr: PullRequestInfo,
  exists: (path: string) => boolean,
): string | null {
  const isFeature = pr.labels.some((l) => l.trim().toLowerCase() === 'feature');
  if (!isFeature) return null;
  const links = pr.body.match(LEGAL_LINK) ?? [];
  if (links.length === 0) {
    return 'A pull request labelled "feature" must link its legal review file (docs/legal/reviews/<file>.md) in the description.';
  }
  if (!links.some(exists)) {
    return `The legal review file linked in the description does not exist in this checkout: ${links.join(', ')}`;
  }
  return null;
}

/** Reads PR_LABELS (comma-separated) and PR_BODY from the environment; never from argv or shell. */
export function runFromEnv(env: NodeJS.ProcessEnv, root = process.cwd()): number {
  const labels = (env['PR_LABELS'] ?? '').split(',').filter((l) => l !== '');
  const problem = checkLegalReviewLink({ labels, body: env['PR_BODY'] ?? '' }, (p) =>
    existsSync(join(root, p)),
  );
  if (problem) console.error(problem);
  return problem ? 1 : 0;
}

if (process.argv[1]?.endsWith('pr-legal-review.ts')) process.exitCode = runFromEnv(process.env);
