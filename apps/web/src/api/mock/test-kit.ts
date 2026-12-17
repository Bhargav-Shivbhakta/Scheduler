import { createMockServer } from './server';

export const NOW = Date.parse('2026-12-16T18:00:00Z');
export const E = 'orgs/o1/units/u1/events';
export const make = (extra: Parameters<typeof createMockServer>[0] = {}) =>
  createMockServer({ now: () => NOW, ...extra });
