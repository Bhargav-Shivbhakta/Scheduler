import { describe, expect, it } from 'vitest';
import { describeEngine } from './index';

describe('calendar engine scaffold', () => {
  it('describes itself', () => {
    const info = describeEngine();
    expect(info.name).toBe('calendar');
    expect(info.purpose.length).toBeGreaterThan(10);
  });
});
