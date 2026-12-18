import { expect, it } from 'vitest';
import { bannerFor } from './DraftBanner';

it('[R-UX-092] a trial organization shows only the trial banner, never the draft banner too', () => {
  expect(bannerFor(true, true)).toBe('trial');
  expect(bannerFor(true, false)).toBe('trial');
});

it('[R-UX-092] other organizations show the draft banner while it is a draft, and nothing after', () => {
  expect(bannerFor(false, true)).toBe('draft');
  expect(bannerFor(false, false)).toBeNull();
});
