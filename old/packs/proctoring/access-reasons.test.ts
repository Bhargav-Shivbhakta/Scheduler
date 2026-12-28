import { describe, expect, it } from 'vitest';
import { engineReason } from './access-reasons';

describe('engineReason', () => {
  it('[R-ACC-033] maps the exam reason to the general code and leaves the others alone', () => {
    expect(engineReason('more_exams')).toBe('more_work');
    expect(engineReason('correction')).toBe('correction');
  });

  it('[R-ACC-033] never reads inherited names and passes unknown values through to be refused', () => {
    expect(engineReason('constructor')).toBe('constructor');
    expect(engineReason(undefined)).toBeUndefined();
    expect(engineReason(5)).toBe(5);
  });
});
