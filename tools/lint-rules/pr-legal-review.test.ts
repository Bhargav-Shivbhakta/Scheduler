import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { checkLegalReviewLink, runFromEnv } from './pr-legal-review';

const file = 'docs/legal/reviews/2026-12-16-claiming.md';
const link = `Legal: ${file}`;
const present = () => true;
const absent = () => false;

describe('legal review link on feature PRs', () => {
  it('[R-DOC-013] fails a feature PR without a legal review link', () => {
    expect(checkLegalReviewLink({ labels: ['feature'], body: 'no link' }, present)).not.toBeNull();
    const dir = { labels: ['Feature'], body: 'docs/legal/reviews/' };
    expect(checkLegalReviewLink(dir, present)).not.toBeNull();
  });

  it('[R-DOC-013] passes a feature PR that links an existing review file', () => {
    expect(checkLegalReviewLink({ labels: ['feature'], body: link }, present)).toBeNull();
  });

  it('[R-DOC-013] fails a feature PR whose linked file does not exist in the checkout', () => {
    const problem = checkLegalReviewLink({ labels: ['feature'], body: link }, absent);
    expect(problem).toMatch(/does not exist/);
  });

  it('[R-DOC-013] does not require a link on other PRs', () => {
    expect(checkLegalReviewLink({ labels: ['docs', 'chore'], body: '' }, absent)).toBeNull();
  });
});

describe('legal review link from the environment', () => {
  it('[R-DOC-013] checks the file on disk and returns an exit code', () => {
    const root = mkdtempSync(join(tmpdir(), 'legal-'));
    mkdirSync(join(root, 'docs/legal/reviews'), { recursive: true });
    writeFileSync(join(root, file), '# review');
    expect(runFromEnv({ PR_LABELS: 'feature,x', PR_BODY: 'none' }, root)).toBe(1);
    expect(runFromEnv({ PR_LABELS: 'feature', PR_BODY: 'docs/legal/reviews/nope.md' }, root)).toBe(
      1,
    );
    expect(runFromEnv({ PR_LABELS: 'feature', PR_BODY: link }, root)).toBe(0);
    expect(runFromEnv({}, root)).toBe(0);
  });
});
