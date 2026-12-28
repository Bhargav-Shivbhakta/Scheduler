import { expect, it } from 'vitest';
import { describePack } from './index';

it('describes the pack scaffold', () => {
  expect(describePack()).toEqual({ id: 'proctoring', status: 'scaffold' });
});
