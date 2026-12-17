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

it('[R-NOT-037] membership.changed requires previousRoles, and may carry a term but nothing else', () => {
  const ok = {
    active: true,
    orgId: 'o',
    personId: 'p',
    previousRoles: ['worker'],
    roles: [],
    unitId: 'u',
  };
  expect(matchesCatalog('membership.changed', ok)).toBe(true);
  expect(matchesCatalog('membership.changed', { ...ok, termId: 't1' })).toBe(true);
  const without = Object.fromEntries(Object.entries(ok).filter(([k]) => k !== 'previousRoles'));
  expect(matchesCatalog('membership.changed', without)).toBe(false);
  expect(matchesCatalog('membership.changed', { ...ok, role: 'worker' })).toBe(false);
});

it('[R-NOT-040] slot.holdEnded is a slot-level event with the slot path, state and reason', () => {
  const ok = { path: 'orgs/o/units/u/events/e/slots/s1', state: 'open', reason: 'hold_expired' };
  expect(matchesCatalog('slot.holdEnded', ok)).toBe(true);
  expect(matchesCatalog('slot.holdEnded', { path: ok.path, state: 'open' })).toBe(false);
  // slot.reopened keeps Calendar's event-level shape.
  expect(
    matchesCatalog('slot.reopened', { path: 'orgs/o/units/u/events/e', unitId: 'u', version: 2 }),
  ).toBe(true);
  expect(matchesCatalog('slot.reopened', ok)).toBe(false);
});
