import { expect, it } from 'vitest';
import { blockerOf, blockerText } from './admin-model';

const base = {
  expiresAt: '2027-01-12T00:00:00.000Z',
  state: 'pending',
  now: Date.parse('2027-01-11T00:00:00Z'),
  loading: false,
  online: true,
  busy: false,
};

it('[R-UX-086] a request that expires while its sheet is open turns the buttons off and says it expired', () => {
  expect(blockerOf(base)).toBeNull();
  const late = { ...base, now: Date.parse('2027-01-12T00:00:00Z') };
  expect(blockerOf(late)).toBe('expired');
  expect(blockerText('expired')).toBe('This request expired.');
});

it('[R-UX-084] while loading, or offline, the actions are off and a sentence says why; a plain save needs no sentence', () => {
  expect(blockerOf({ ...base, loading: true })).toBe('loading');
  expect(blockerText('loading')).toBe('Loading the latest. You can decide when it has loaded.');
  expect(blockerOf({ ...base, online: false })).toBe('offline');
  expect(blockerText('offline')).toBe('Decisions and uploads need a connection.');
  expect(blockerOf({ ...base, busy: true })).toBe('busy');
  expect(blockerText('busy')).toBeNull();
});
