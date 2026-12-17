import { expect, it } from 'vitest';
import { EVENT_PAYLOAD_FIELDS, matchesCatalog } from './event-catalog';

it('[R-NOT-032] the catalog lists the fields of each shared event and matches a payload exactly', () => {
  expect(Object.keys(EVENT_PAYLOAD_FIELDS)).toContain('attendance.noShow');
  const ok = { path: 'p', unitId: 'u', version: 2 };
  expect(matchesCatalog('slot.reopened', ok)).toBe(true);
  expect(matchesCatalog('slot.reopened', { ...ok, extra: 1 })).toBe(false);
  expect(matchesCatalog('slot.reopened', { path: 'p' })).toBe(false);
  expect(matchesCatalog('slot.reopened', { path: 'p', unitId: 'u', other: 2 })).toBe(false);
  expect(matchesCatalog('slot.reopened', null)).toBe(false);
  const moved = { path: 'p', personId: 'w', state: 's', reason: 'r', minutes: 1 };
  expect(matchesCatalog('slot.released', moved)).toBe(true);
  expect(matchesCatalog('slot.released', { ...moved, late: true })).toBe(true);
  expect(matchesCatalog('slot.released', { ...moved, other: 1 })).toBe(false);
  expect(matchesCatalog('slot.reopened', 'x')).toBe(false);
});
