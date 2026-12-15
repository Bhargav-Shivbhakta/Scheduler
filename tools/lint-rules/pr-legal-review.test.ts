import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { checkLegalReviewLink, runFromEnv, type Checkout } from './pr-legal-review';

const file = 'docs/legal/reviews/2026-12-16-claiming.md';
const pr = { labels: ['feature'], body: `Legal: ${file}` };
const checkout = (
  over: Partial<Checkout> = {},
  text: string | null = '## Verdict\nOK',
): Checkout => ({
  changed: [file],
  read: () => text,
  ...over,
});

describe('legal review link on feature PRs', () => {
  it('[R-DOC-013] fails a feature PR without a legal review link', () => {
    expect(
      checkLegalReviewLink({ labels: ['feature'], body: 'no link' }, checkout()),
    ).not.toBeNull();
    const dir = { labels: ['Feature'], body: 'docs/legal/reviews/' };
    expect(checkLegalReviewLink(dir, checkout())).not.toBeNull();
  });

  it('[R-DOC-013] passes a feature PR that links a changed, non-empty review with a verdict', () => {
    expect(checkLegalReviewLink(pr, checkout())).toBeNull();
  });

  it('[R-DOC-013] fails when the linked file is not part of the PR diff', () => {
    expect(checkLegalReviewLink(pr, checkout({ changed: [] }))).toMatch(/not added or modified/);
  });

  it('[R-DOC-013] fails when the file is missing, empty or has no verdict line', () => {
    expect(checkLegalReviewLink(pr, checkout({}, null))).toMatch(/does not exist/);
    expect(checkLegalReviewLink(pr, checkout({}, '  \n'))).toMatch(/is empty/);
    expect(checkLegalReviewLink(pr, checkout({}, '# Review\nlooks fine'))).toMatch(/no "Verdict"/);
  });

  it('[R-DOC-013] does not require a link on other PRs', () => {
    expect(
      checkLegalReviewLink({ labels: ['docs'], body: '' }, checkout({ changed: [] })),
    ).toBeNull();
  });
});

function gitRepo(): { root: string; base: string } {
  const root = mkdtempSync(join(tmpdir(), 'legal-'));
  const git = (...a: string[]) => execFileSync('git', a, { cwd: root }).toString().trim();
  git('init', '-q');
  git('config', 'user.email', 't@example.com');
  git('config', 'user.name', 't');
  writeFileSync(join(root, 'a.txt'), 'a');
  git('add', '.');
  git('commit', '-qm', 'base');
  const base = git('rev-parse', 'HEAD');
  mkdirSync(join(root, 'docs/legal/reviews'), { recursive: true });
  writeFileSync(join(root, file), '# Review\nVerdict: approved\n');
  git('add', '.');
  git('commit', '-qm', 'review');
  return { root, base };
}

describe('legal review link from the environment and git diff', () => {
  it('[R-DOC-013] uses the PR diff against the base commit and returns an exit code', () => {
    const { root, base } = gitRepo();
    const env = { PR_LABELS: 'feature', PR_BODY: pr.body, PR_BASE_SHA: base };
    expect(runFromEnv(env, root)).toBe(0);
    expect(runFromEnv({ ...env, PR_BODY: 'none' }, root)).toBe(1);
    expect(runFromEnv({ ...env, PR_BODY: 'docs/legal/reviews/nope.md' }, root)).toBe(1);
    expect(runFromEnv({ PR_LABELS: 'docs' }, root)).toBe(0);
  });

  it('[R-DOC-013] a review that already existed on the base branch does not count', () => {
    const { root } = gitRepo();
    const head = execFileSync('git', ['rev-parse', 'HEAD'], { cwd: root }).toString().trim();
    const env = { PR_LABELS: 'feature', PR_BODY: pr.body, PR_BASE_SHA: head };
    expect(runFromEnv(env, root)).toBe(1);
  });

  it('[R-DOC-013] rejects a base value that is not a full commit SHA', () => {
    expect(() =>
      runFromEnv({ PR_LABELS: 'feature', PR_BODY: pr.body, PR_BASE_SHA: '--help' }),
    ).toThrow(/full commit SHA/);
  });
});
