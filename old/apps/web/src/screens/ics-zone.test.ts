import { expect, it } from 'vitest';
import { durationText, localBasic, offsetText, vtimezone } from './ics-zone';

const LA = 'America/Los_Angeles';

it('[R-UX-052] writes the wall clock of the organization zone, not UTC', () => {
  expect(localBasic('2026-12-18T18:00:00Z', LA)).toBe('20261218T100000');
  expect(localBasic('2026-07-01T17:00:00Z', LA)).toBe('20260701T100000');
  expect(offsetText(-480)).toBe('-0800');
  expect(offsetText(330)).toBe('+0530');
});

it('[R-UX-052] a normal day has one observance with the right offset', () => {
  const z = vtimezone('2026-12-18T18:00:00Z', '2026-12-18T20:00:00Z', LA).join('\n');
  expect(z).toContain('TZID:America/Los_Angeles');
  expect(z).toContain('TZOFFSETTO:-0800');
  expect(z).toContain('TZNAME:PST');
  expect(z.match(/BEGIN:(STANDARD|DAYLIGHT)/g)).toHaveLength(1);
});

it('[R-UX-052] spring-forward day: an exam over the change gets both observances', () => {
  // 2026-03-08, clocks go from 2:00 PST to 3:00 PDT at 10:00 UTC.
  const z = vtimezone('2026-03-08T09:00:00Z', '2026-03-08T12:00:00Z', LA).join('\n');
  expect(z).toContain('TZOFFSETTO:-0800');
  expect(z).toContain('TZOFFSETTO:-0700');
  expect(z).toContain('BEGIN:DAYLIGHT');
  expect(z).toContain('DTSTART:20260308T020000');
  expect(localBasic('2026-03-08T11:00:00Z', LA)).toBe('20260308T040000');
});

it('[R-UX-052] fall-back day: the repeated hour keeps its offset', () => {
  const z = vtimezone('2026-11-01T08:30:00Z', '2026-11-01T10:30:00Z', LA).join('\n');
  expect(z).toContain('TZOFFSETFROM:-0700');
  expect(z).toContain('TZOFFSETTO:-0800');
  expect(localBasic('2026-11-01T08:30:00Z', LA)).toBe('20261101T013000');
  expect(localBasic('2026-11-01T09:30:00Z', LA)).toBe('20261101T013000');
});

it('[R-UX-052] an exam that crosses midnight ends on the next local date', () => {
  expect(localBasic('2026-12-17T07:00:00Z', LA)).toBe('20261216T230000');
  expect(localBasic('2026-12-17T09:00:00Z', LA)).toBe('20261217T010000');
});

it('[R-UX-052] the onset is 02:00 on both change days', () => {
  const fall = vtimezone('2026-11-01T08:30:00Z', '2026-11-01T10:30:00Z', LA).join('\n');
  expect(fall).toContain('DTSTART:20261101T020000');
});

it('[R-UX-052] the length survives the fall-back hour and is never zero', () => {
  // 01:30 PDT to 01:30 PST: the same wall clock, one real hour apart.
  expect(durationText('2026-11-01T08:30:00Z', '2026-11-01T09:30:00Z')).toBe('PT1H');
  // 01:30 PST to 03:30 PDT on the spring-forward day is two real hours.
  expect(durationText('2026-03-08T09:30:00Z', '2026-03-08T11:30:00Z')).toBe('PT2H');
  expect(durationText('2026-12-17T18:00:00Z', '2026-12-17T19:50:00Z')).toBe('PT1H50M');
  expect(durationText('2026-12-17T18:00:00Z', '2026-12-17T18:00:00Z')).toBe('PT1M');
});
