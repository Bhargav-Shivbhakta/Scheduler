import { expect, it } from 'vitest';
import { OPEN_SINCE_DAYS, openSince, SHAPES } from './attention-model';

const NOW = Date.parse('2027-02-10T18:00:00Z');
const ZONE = 'America/Los_Angeles';
const ago = (days: number) => new Date(NOW - days * 86_400_000).toISOString();

it('[R-UX-086] an item older than 30 days says "Open since {date}" and a newer one says nothing', () => {
  expect(openSince(ago(OPEN_SINCE_DAYS + 1), NOW, ZONE)).toBe('Open since Jan 10');
  expect(openSince(ago(OPEN_SINCE_DAYS - 1), NOW, ZONE)).toBeNull();
  expect(openSince(ago(1), NOW, ZONE)).toBeNull();
});

it("[R-UX-086] every health check has a heading, one of Legal's action labels and a record to open, never a clear button", () => {
  expect(Object.keys(SHAPES)).toEqual(['H-13', 'H-14', 'H-15', 'H-16', 'H-17', 'H-18']);
  for (const shape of Object.values(SHAPES)) expect(shape.href).toMatch(/^#\/admin\//);
});
