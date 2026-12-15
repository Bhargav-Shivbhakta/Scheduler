import { describe, expect, it } from 'vitest';
import { describeEngine } from './index';

describe('identity engine scaffold', () => {
  it('describes itself', () => {
    const info = describeEngine();
    expect(info.name).toBe('identity');
    expect(info.purpose.length).toBeGreaterThan(10);
  });
});
