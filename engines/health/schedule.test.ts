import { expect, it } from 'vitest';
import { decideStart, minusDays } from './schedule';

const LA = 'America/Los_Angeles';
const at = (iso: string) => Date.parse(iso);

it('[R-HLT-001] a normal night starts at 02:00 org time and not before', () => {
  expect(decideStart(at('2027-02-02T09:59:00Z'), LA, false)).toEqual({ action: 'wait' });
  expect(decideStart(at('2027-02-02T10:00:00Z'), LA, false)).toEqual({
    action: 'start',
    date: '2027-02-02',
  });
});

it('[R-HLT-001] spring forward: 02:00 does not exist, so the run starts at 03:00 PDT', () => {
  expect(decideStart(at('2027-03-14T09:59:00Z'), LA, false)).toEqual({ action: 'wait' });
  expect(decideStart(at('2027-03-14T10:00:00Z'), LA, false)).toEqual({
    action: 'start',
    date: '2027-03-14',
  });
});

it('[R-HLT-001] fall back: 02:00 happens once, and the date marker stops a second run', () => {
  expect(decideStart(at('2027-11-07T08:30:00Z'), LA, false)).toEqual({ action: 'wait' });
  expect(decideStart(at('2027-11-07T09:30:00Z'), LA, false)).toEqual({ action: 'wait' });
  expect(decideStart(at('2027-11-07T10:00:00Z'), LA, false)).toEqual({
    action: 'start',
    date: '2027-11-07',
  });
  expect(decideStart(at('2027-11-07T11:00:00Z'), LA, true)).toEqual({
    action: 'exists',
    date: '2027-11-07',
  });
});

it('[R-HLT-001] an outage until 05:59 still runs; from 06:00 the date is missed', () => {
  expect(decideStart(at('2027-02-02T13:59:00Z'), LA, false)).toEqual({
    action: 'start',
    date: '2027-02-02',
  });
  expect(decideStart(at('2027-02-02T14:00:00Z'), LA, false)).toEqual({
    action: 'missed',
    date: '2027-02-02',
  });
});

it('[R-HLT-001] another zone uses its own wall clock; a missing or bad zone is refused', () => {
  expect(decideStart(at('2027-02-01T19:30:00Z'), 'Asia/Kolkata', false)).toEqual({
    action: 'wait',
  });
  expect(decideStart(at('2027-02-01T21:30:00Z'), 'Asia/Kolkata', false)).toEqual({
    action: 'start',
    date: '2027-02-02',
  });
  expect(() => decideStart(1, undefined, false)).toThrow('time zone is required');
  expect(() => decideStart(1, 'Mars/Base', false)).toThrow('not valid');
  expect(() => decideStart(Number.NaN, LA, false)).toThrow('instant');
});

it('minusDays counts calendar days across a month end', () => {
  expect(minusDays('2027-03-02', 3)).toBe('2027-02-27');
});
