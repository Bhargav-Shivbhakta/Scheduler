import { expect, it } from 'vitest';
import { pingHandler } from './ping';

it('returns ok', () => {
  expect(pingHandler()).toEqual({ ok: true });
});
