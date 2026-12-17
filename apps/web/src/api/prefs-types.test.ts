import { expect, it } from 'vitest';
import { PREF_TYPES } from './types';

it('[R-API-017] a worker’s notification settings list "a spot reopens" among the required notices', () => {
  expect(PREF_TYPES.optional).not.toContain('slotReopened');
  expect(PREF_TYPES.required).toContain('slotReopened');
  expect(PREF_TYPES.optional).toEqual(['slotsOpen', 'examReminder', 'weeklySummary']);
});
