import { describe, expect, it } from 'vitest';
import { describeEngine } from './index';

describe('attendance engine', () => {
  it('describes itself', () => {
    const info = describeEngine();
    expect(info.name).toBe('attendance');
    expect(info.purpose.length).toBeGreaterThan(10);
  });
});
