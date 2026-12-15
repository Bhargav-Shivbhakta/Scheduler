export interface PullRequestInfo {
  readonly labels: readonly string[];
  readonly body: string;
}

const LEGAL_LINK = /docs\/legal\/reviews\/[\w.-]+\.md/;

// @rule R-DOC-013
export function checkLegalReviewLink(pr: PullRequestInfo): string | null {
  const isFeature = pr.labels.some((l) => l.trim().toLowerCase() === 'feature');
  if (!isFeature || LEGAL_LINK.test(pr.body)) return null;
  return 'A pull request labelled "feature" must link its legal review file (docs/legal/reviews/<file>.md) in the description.';
}

/** Reads PR_LABELS (comma-separated) and PR_BODY from the environment; never from argv or shell. */
export function runFromEnv(env: NodeJS.ProcessEnv): number {
  const labels = (env['PR_LABELS'] ?? '').split(',').filter((l) => l !== '');
  const problem = checkLegalReviewLink({ labels, body: env['PR_BODY'] ?? '' });
  if (problem) console.error(problem);
  return problem ? 1 : 0;
}

if (process.argv[1]?.endsWith('pr-legal-review.ts')) process.exitCode = runFromEnv(process.env);
