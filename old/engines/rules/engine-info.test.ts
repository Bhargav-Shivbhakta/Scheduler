import { describe, expect, it } from 'vitest';
import { describeEngine } from './index';

describe('rules engine scaffold', () => {
  it('describes itself', () => {
    const info = describeEngine();
    expect(info.name).toBe('rules');
    expect(info.purpose.length).toBeGreaterThan(10);
  });
});
