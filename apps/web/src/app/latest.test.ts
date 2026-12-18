import { expect, it } from 'vitest';
import { createLatest, createSingleFlight, dataFor } from './latest';

it('[R-UX-084] a slow answer for the unit left behind is dropped when a newer request has started', () => {
  const l = createLatest();
  const slowFirst = l.next();
  const second = l.next();
  expect(l.isCurrent(slowFirst)).toBe(false);
  expect(l.isCurrent(second)).toBe(true);
});

it('[R-UX-084] data loaded for one unit, week or part is not shown under another key', () => {
  const loaded = { key: 'u1', data: ['row of u1'] };
  expect(dataFor(loaded, 'u1')).toEqual(['row of u1']);
  expect(dataFor(loaded, 'u2')).toBeUndefined();
});

it('[R-UX-084] a reload of the same key keeps its data in place', () => {
  expect(dataFor({ key: 'w1', data: 3 }, 'w1')).toBe(3);
});

it('[R-UX-084] a double tap runs the action once: the second tap while busy is ignored, and the next one after it works', () => {
  const flight = createSingleFlight();
  expect(flight.start()).toBe(true);
  expect(flight.start()).toBe(false);
  flight.finish();
  expect(flight.start()).toBe(true);
});
