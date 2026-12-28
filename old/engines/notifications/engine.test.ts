import { expect, it } from 'vitest';
import * as engine from './index';
import { invalidInput, isNotificationsError, NotificationsError, recordInvalid } from './errors';
import { parseEventPath } from './paths';
import { EVENT_PATH, SLOT_PATH } from './testing.ports.fakes';

it('describes itself and exports its public interface only through index.ts', () => {
  expect(engine.describeEngine()).toMatchObject({ name: 'notifications' });
  for (const name of ['enqueue', 'cancelQueued', 'updatePrefs', 'calendarFeed', 'runSender'])
    expect(typeof engine[name as keyof typeof engine]).toBe('function');
  expect(Object.keys(engine.TEMPLATES)).toContain('unfilled_24');
});

it('has typed errors that recognise themselves', () => {
  expect(isNotificationsError(invalidInput('x'))).toBe(true);
  expect(isNotificationsError(new Error('x'))).toBe(false);
  expect(recordInvalid('x')).toBeInstanceOf(NotificationsError);
  expect(recordInvalid('x').code).toBe('RECORD_INVALID');
});

it('reads the event from an event path or a slot path and refuses anything else', () => {
  expect(parseEventPath(EVENT_PATH)).toMatchObject({ orgId: 'orgA', unitId: 'u1', eventId: 'e1' });
  expect(parseEventPath(SLOT_PATH).path).toBe(EVENT_PATH);
  for (const bad of [
    undefined,
    5,
    '',
    'orgs/a',
    `${EVENT_PATH}/x`,
    'orgs/a/units/u/events/e/slots/',
  ])
    expect(() => parseEventPath(bad)).toThrow('event path');
});
