import { describe, expect, it } from 'vitest';
import { checkLegalReviewLink, runFromEnv } from './pr-legal-review';

const link = 'Legal: docs/legal/reviews/2026-12-16-claiming.md';

describe('legal review link on feature PRs', () => {
  it('[R-DOC-013] fails a feature PR without a legal review link', () => {
    expect(checkLegalReviewLink({ labels: ['feature'], body: 'no link' })).not.toBeNull();
    expect(
      checkLegalReviewLink({ labels: ['Feature'], body: 'docs/legal/reviews/' }),
    ).not.toBeNull();
  });

  it('[R-DOC-013] passes a feature PR that links a review file', () => {
    expect(checkLegalReviewLink({ labels: ['feature'], body: link })).toBeNull();
  });

  it('[R-DOC-013] does not require a link on other PRs', () => {
    expect(checkLegalReviewLink({ labels: ['docs', 'chore'], body: '' })).toBeNull();
  });

  it('[R-DOC-013] reads labels and body from the environment and returns an exit code', () => {
    expect(runFromEnv({ PR_LABELS: 'feature,x', PR_BODY: 'none' })).toBe(1);
    expect(runFromEnv({ PR_LABELS: 'feature', PR_BODY: link })).toBe(0);
    expect(runFromEnv({})).toBe(0);
  });
});
