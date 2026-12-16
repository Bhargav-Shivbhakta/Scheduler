import { expect, it } from 'vitest';
import { RulesError } from '../rules';
import { CalendarError, invalidInput, isCalendarError, viaRules } from './errors';
import { parseEventPath, parseOfferingPath } from './paths';
import { requireId, requireInstant } from './validate';

it('identifies its own typed errors', () => {
  expect(isCalendarError(invalidInput('x'))).toBe(true);
  expect(isCalendarError(new Error('x'))).toBe(false);
  expect(new CalendarError('EVENT_LOCKED', 'x').code).toBe('EVENT_LOCKED');
});

it('turns a Rules error into INVALID_INPUT and passes every other error through', () => {
  const rules = new RulesError('INVALID_INPUT', 'bad policy');
  expect(() =>
    viaRules(() => {
      throw rules;
    }),
  ).toThrow(CalendarError);
  const other = new Error('boom');
  expect(() =>
    viaRules(() => {
      throw other;
    }),
  ).toThrow(other);
  expect(() =>
    viaRules(() => {
      throw 'text';
    }),
  ).toThrow('text');
  expect(viaRules(() => 5)).toBe(5);
});

it('accepts only full event and offering paths', () => {
  expect(parseEventPath('orgs/o/units/u/events/e1')).toEqual({
    orgId: 'o',
    unitId: 'u',
    eventId: 'e1',
  });
  expect(parseOfferingPath('orgs/o/units/u/offerings/f1').id).toBe('f1');
  for (const bad of [
    5,
    null,
    'orgs/o/units/u/events',
    'orgs/o/units/u/events/a/slots/b',
    `orgs/o/units/u/events/${'x'.repeat(49)}`,
  ])
    expect(() => parseEventPath(bad)).toThrow(CalendarError);
  for (const bad of [5, 'orgs/o/units/u/events/e1'])
    expect(() => parseOfferingPath(bad)).toThrow(CalendarError);
});

it('checks IDs and instants', () => {
  expect(requireId('abc_1-2', 'x')).toBe('abc_1-2');
  for (const bad of [5, '', 'a/b', 'a'.repeat(65)])
    expect(() => requireId(bad, 'x')).toThrow(CalendarError);
  expect(requireInstant('2027-03-10T18:00:00.000Z', 'x')).toBe(Date.UTC(2027, 2, 10, 18));
  for (const bad of [5, '2027-03-10', '2027-02-30T18:00:00.000Z', '2027-03-10T18:00:00Z'])
    expect(() => requireInstant(bad, 'x')).toThrow(CalendarError);
});
