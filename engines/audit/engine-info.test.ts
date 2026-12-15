import { describe, expect, it } from 'vitest';
import { describeEngine } from './index';

describe('audit engine scaffold', () => {
  it('describes itself', () => {
    const info = describeEngine();
    expect(info.name).toBe('audit');
    expect(info.purpose.length).toBeGreaterThan(10);
  });
});
