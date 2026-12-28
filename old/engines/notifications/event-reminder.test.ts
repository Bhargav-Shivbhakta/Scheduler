import { expect, it } from 'vitest';
import { MUTABLE_KINDS, TEMPLATES, isTemplateKind } from './index';

it('[R-API-017] the event reminder is its own personal notice that a person may switch off', () => {
  expect(isTemplateKind('event_reminder')).toBe(true);
  expect(TEMPLATES.event_reminder).toMatchObject({
    cls: 'personal',
    audience: 'worker',
    mutable: true,
    required: false,
  });
  expect(MUTABLE_KINDS).toContain('event_reminder');
  expect(TEMPLATES.slot_claimed).not.toBe(TEMPLATES.event_reminder);
});
