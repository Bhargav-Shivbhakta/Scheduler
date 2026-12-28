import { expect, it } from 'vitest';
import { describeEngine } from './index';

it('describes itself', () => {
  const info = describeEngine();
  expect(info.name).toBe('hours');
  expect(info.purpose.length).toBeGreaterThan(10);
});
